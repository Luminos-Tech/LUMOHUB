"""LUMO Family v2 security core (Phase 1.2).

Framework-free on purpose: functions raise SecurityError subclasses carrying
``code`` and ``http_status`` so Phase 1.3 can map them to the v2 error envelope.
Secrets are never logged and never placed in exception messages.

Single-worker note: nonce and ws_ticket stores live in process RAM (Spec §1.3,
``--workers 1``). Both sit behind small interfaces so Redis can replace them later.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Callable, Mapping, Optional, Protocol

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

HMAC_SKEW_SECONDS = 60
NONCE_TTL_SECONDS = 120
WS_TICKET_TTL_SECONDS = 30
WS_AUTH_TIMEOUT_SECONDS = 10.0
WS_AUTH_MAX_FRAME_BYTES = 2048
_NONCE_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")
_SIG_RE = re.compile(r"^[0-9a-f]{64}$")
_SERIAL_RE = re.compile(r"^[A-Za-z0-9-]{4,32}$")


class SecurityError(Exception):
    code = "SECURITY_ERROR"
    http_status = 400

    def __init__(self, code: Optional[str] = None):
        self.code = code or self.code
        super().__init__(self.code)


class HubAuthError(SecurityError):
    code, http_status = "HUB_AUTH_FAILED", 401


class ProxyTokenError(SecurityError):
    code, http_status = "INTERNAL_PROXY_FORBIDDEN", 403


class WsTicketError(SecurityError):
    code, http_status = "WS_TICKET_INVALID", 401


class WsAuthError(SecurityError):
    code, http_status = "WS_AUTH_FAILED", 401


class SecretCryptoError(SecurityError):
    code, http_status = "SECRET_DECRYPT_FAILED", 500


def sha256_hex(data: bytes | str) -> str:
    return hashlib.sha256(data.encode() if isinstance(data, str) else data).hexdigest()


def _b64u(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _unb64u(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# ── Passwords: Argon2id + bcrypt dual-verify with lazy rehash ───────────────
@lru_cache(maxsize=1)
def password_context():
    from passlib.context import CryptContext  # lazy: keeps module importable without passlib

    return CryptContext(schemes=["argon2", "bcrypt"], deprecated="auto")


def hash_password(plain: str) -> str:
    return password_context().hash(plain)


@lru_cache(maxsize=1)
def _dummy_argon2_hash() -> str:
    return hash_password("lumo-constant-time-dummy-password-9821")


def verify_and_lazy_rehash(plain: str, stored_hash: str) -> tuple[bool, Optional[str]]:
    """Return (ok, new_hash). new_hash is set only when ok and the stored hash is
    deprecated (v1 bcrypt) so the caller persists it. Malformed hashes -> (False, None)."""
    if not plain or not stored_hash:
        return False, None
    try:
        return password_context().verify_and_update(plain, stored_hash)
    except (ValueError, TypeError):
        return False, None
    except Exception as exc:  # passlib UnknownHashError and friends
        if exc.__class__.__name__ in {"UnknownHashError", "MalformedHashError"}:
            return False, None
        raise


def verify_password_constant_time(plain: str, stored_hash: Optional[str]) -> tuple[bool, Optional[str]]:
    """Verify password while always running Argon2id even when the user account is absent."""
    if not stored_hash:
        if plain:
            try:
                password_context().verify(plain, _dummy_argon2_hash())
            except Exception:
                pass
        return False, None
    return verify_and_lazy_rehash(plain, stored_hash)


# ── BFF guard ───────────────────────────────────────────────────────────────
def verify_internal_proxy_token(header_value: Optional[str], expected: Optional[str] = None) -> None:
    """Constant-time check of X-Internal-Proxy-Token. A missing/short server token
    fails closed (ConfigError) instead of letting every request through."""
    wanted = expected if expected is not None else settings.proxy_token_value()
    if not header_value or not hmac.compare_digest(header_value.encode(), wanted.encode()):
        raise ProxyTokenError()


# ── Device secret at rest (lumo_hubs.device_secret_enc) ─────────────────────
def generate_device_secret() -> bytes:
    return secrets.token_bytes(32)


def encrypt_device_secret(secret: bytes, serial_code: str, key: Optional[bytes] = None) -> str:
    key = key or settings.device_key_bytes()
    nonce = os.urandom(12)
    ct = AESGCM(key).encrypt(nonce, secret, f"lumo-hub-secret:v1:{serial_code}".encode())
    return "v1." + _b64u(nonce + ct)


def decrypt_device_secret(token: str, serial_code: str, key: Optional[bytes] = None) -> bytes:
    key = key or settings.device_key_bytes()
    try:
        version, _, body = token.partition(".")
        if version != "v1":
            raise ValueError
        raw = _unb64u(body)
        return AESGCM(key).decrypt(raw[:12], raw[12:], f"lumo-hub-secret:v1:{serial_code}".encode())
    except (InvalidTag, ValueError, TypeError) as exc:
        raise SecretCryptoError() from exc


# ── Hub HMAC-SHA256 with anti-replay (Spec §6.2) ────────────────────────────
class NonceStore(Protocol):
    def claim(self, key: str, ttl_seconds: int) -> bool:
        """Atomically record key. True = first use, False = replay."""


class InMemoryNonceStore:
    def __init__(self, clock: Callable[[], float] = time.monotonic, max_items: int = 50_000):
        self._seen: dict[str, float] = {}
        self._lock = threading.Lock()
        self._clock, self._max = clock, max_items

    def claim(self, key: str, ttl_seconds: int = NONCE_TTL_SECONDS) -> bool:
        now = self._clock()
        with self._lock:
            if len(self._seen) >= self._max // 2:
                self._seen = {k: e for k, e in self._seen.items() if e > now}
            if len(self._seen) >= self._max:
                raise HubAuthError("HUB_NONCE_STORE_FULL")
            expires = self._seen.get(key)
            if expires is not None and expires > now:
                return False
            self._seen[key] = now + ttl_seconds
            return True


nonce_store: NonceStore = InMemoryNonceStore()
PROCESS_BOOT_TS = int(time.time())  # requests signed before this boot are refused (restart-replay guard)


@dataclass(frozen=True)
class HubSignatureHeaders:
    serial: str
    timestamp: int
    nonce: str
    signature: str


def parse_hub_headers(headers: Mapping[str, str]) -> HubSignatureHeaders:
    low = {k.lower(): v for k, v in headers.items()}
    serial, ts, nonce, sig = (low.get(h) for h in ("x-device-serial", "x-timestamp", "x-nonce", "x-signature"))
    if not (serial and ts and nonce and sig) or not _SERIAL_RE.match(serial) or not ts.isdigit() or len(ts) > 12:
        raise HubAuthError("HUB_AUTH_HEADERS_INVALID")
    if not _NONCE_RE.match(nonce) or not _SIG_RE.match(sig.lower()):
        raise HubAuthError("HUB_AUTH_HEADERS_INVALID")
    return HubSignatureHeaders(serial, int(ts), nonce, sig.lower())


def canonical_request(method: str, path: str, timestamp: int | str, nonce: str, body: bytes) -> bytes:
    """METHOD\\nPATH\\nX_TIMESTAMP\\nX_NONCE\\nSHA256_HEX(RAW_BODY). PATH includes ?query when present."""
    return "\n".join((method.upper(), path, str(timestamp), nonce, sha256_hex(bytes(body)))).encode()


def sign_hub_request(secret: bytes, method: str, path: str, timestamp: int, nonce: str, body: bytes = b"") -> str:
    return hmac.new(secret, canonical_request(method, path, timestamp, nonce, body), hashlib.sha256).hexdigest()


def verify_hub_signature(
    *, secret: bytes, method: str, path: str, headers: HubSignatureHeaders, body: bytes,
    now: Optional[float] = None, store: Optional[NonceStore] = None, boot_floor: Optional[int] = None,
) -> None:
    """Order matters: signature first (so strangers cannot burn nonces), then skew, then atomic nonce claim."""
    expected = sign_hub_request(secret, method, path, headers.timestamp, headers.nonce, body)
    if not hmac.compare_digest(expected, headers.signature):
        raise HubAuthError("HUB_SIGNATURE_INVALID")
    current = time.time() if now is None else now
    if abs(current - headers.timestamp) > HMAC_SKEW_SECONDS:
        raise HubAuthError("HUB_TIMESTAMP_SKEW")
    floor = PROCESS_BOOT_TS if boot_floor is None else boot_floor
    if headers.timestamp < floor:
        raise HubAuthError("HUB_TIMESTAMP_BEFORE_BOOT")
    if not (store or nonce_store).claim(f"{headers.serial}:{headers.nonce}", NONCE_TTL_SECONDS):
        raise HubAuthError("HUB_NONCE_REPLAY")


# ── Family WebSocket one-time ticket (Spec §4.4) ────────────────────────────
class WsTicketStore:
    def __init__(self, clock: Callable[[], float] = time.monotonic, max_items: int = 10_000):
        self._items: dict[str, tuple[float, dict[str, Any]]] = {}
        self._lock = threading.Lock()
        self._clock, self._max = clock, max_items

    def issue(self, claims: dict[str, Any], ttl_seconds: int = WS_TICKET_TTL_SECONDS) -> str:
        ticket = secrets.token_urlsafe(32)
        now = self._clock()
        with self._lock:
            self._items = {k: v for k, v in self._items.items() if v[0] > now}
            if len(self._items) >= self._max:
                raise WsTicketError("WS_TICKET_STORE_FULL")
            self._items[sha256_hex(ticket)] = (now + ttl_seconds, dict(claims))
        return ticket

    def consume(self, ticket: str) -> dict[str, Any]:
        """pop() under the lock = single-use. Expired tickets are burned too."""
        with self._lock:
            entry = self._items.pop(sha256_hex(ticket or ""), None)
        if entry is None:
            raise WsTicketError("WS_TICKET_INVALID")
        if entry[0] <= self._clock():
            raise WsTicketError("WS_TICKET_EXPIRED")
        return entry[1]


ws_ticket_store = WsTicketStore()


def _active_ws_ticket_store():
    if settings.REDIS_URL.strip():
        from app.services.v2.redis_state import RedisWsTicketStore, get_sync_redis

        client = get_sync_redis(settings.REDIS_URL)
        if client is not None:
            return RedisWsTicketStore(client, prefix=settings.REDIS_KEY_PREFIX)
    return ws_ticket_store


def issue_ws_ticket(user_id: int, **extra: Any) -> str:
    return _active_ws_ticket_store().issue({"user_id": user_id, **extra})


def consume_ws_ticket_atomic(ticket: str) -> dict[str, Any]:
    return _active_ws_ticket_store().consume(ticket)


async def receive_ws_auth_ticket(websocket: Any, timeout: float = WS_AUTH_TIMEOUT_SECONDS) -> str:
    """Wait for the first frame {"type":"auth","ticket":"..."}; never read tokens from the URL.
    Caller must close the socket (code 1008) on WsAuthError and must not subscribe before success."""
    try:
        text = await asyncio.wait_for(websocket.receive_text(), timeout=timeout)
    except asyncio.TimeoutError as exc:
        raise WsAuthError("WS_AUTH_TIMEOUT") from exc
    if len(text.encode()) > WS_AUTH_MAX_FRAME_BYTES:
        raise WsAuthError("WS_AUTH_MALFORMED")
    try:
        frame = json.loads(text)
    except (ValueError, TypeError) as exc:
        raise WsAuthError("WS_AUTH_MALFORMED") from exc
    ticket = frame.get("ticket") if isinstance(frame, dict) and frame.get("type") == "auth" else None
    if not isinstance(ticket, str) or not 16 <= len(ticket) <= 128:
        raise WsAuthError("WS_AUTH_MALFORMED")
    return ticket
