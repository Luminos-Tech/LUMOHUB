"""Short-lived concurrency grace cache for multi-tab cookie/bearer refresh rotation."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import threading
import time
from typing import Any

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings
from app.core.security_v2 import sha256_hex

logger = logging.getLogger(__name__)
_LOCK = threading.Lock()
_MEMORY_GRACE: dict[str, tuple[float, int, str, bytes]] = {}
_FAMILY_INDEX: dict[tuple[int, str], set[str]] = {}


def _grace_cipher() -> Fernet | None:
    secret = (settings.SECRET_KEY or "").strip()
    if len(secret) < 16:
        return None
    derived = hashlib.sha256(b"lumo-refresh-grace:" + secret.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(derived))


def _redis_client():
    if not settings.REDIS_URL.strip():
        return None
    from app.services.v2.redis_state import get_sync_redis

    return get_sync_redis(settings.REDIS_URL)


def _redis_key(old_token_hash: str) -> str:
    return f"{settings.REDIS_KEY_PREFIX.rstrip(':')}:refresh_grace:{old_token_hash}"


def _family_key(user_id: int, family_id: str) -> str:
    return f"{settings.REDIS_KEY_PREFIX.rstrip(':')}:refresh_grace_fam:{user_id}:{family_id}"


def store_refresh_grace(
    *,
    old_token_hash: str,
    user_id: int,
    family_id: str,
    successor_token_hash: str,
    replacement_refresh_token: str,
    platform: str,
    ip_prefix: str | None,
    ttl_seconds: int,
) -> None:
    if ttl_seconds <= 0:
        return
    cipher = _grace_cipher()
    if cipher is None:
        return
    payload = json.dumps(
        {
            "user_id": user_id,
            "family_id": family_id,
            "successor_hash": successor_token_hash,
            "refresh_token": replacement_refresh_token,
            "platform": platform,
            "ip_prefix": ip_prefix,
        }
    ).encode("utf-8")
    sealed = cipher.encrypt(payload)
    client = _redis_client()
    if client is not None:
        try:
            rkey = _redis_key(old_token_hash)
            fkey = _family_key(user_id, family_id)
            pipe = client.pipeline()
            pipe.set(rkey, sealed, ex=ttl_seconds)
            pipe.sadd(fkey, rkey)
            pipe.expire(fkey, max(ttl_seconds + 5, 30))
            pipe.execute()
            return
        except Exception as exc:
            logger.warning("Redis store_refresh_grace failed: %s", exc)
    exp = time.monotonic() + ttl_seconds
    with _LOCK:
        _purge_expired_locked(time.monotonic())
        _MEMORY_GRACE[old_token_hash] = (exp, user_id, family_id, sealed)
        _FAMILY_INDEX.setdefault((user_id, family_id), set()).add(old_token_hash)


def _purge_expired_locked(now: float) -> None:
    expired = [k for k, (exp, *_rest) in _MEMORY_GRACE.items() if exp <= now]
    for k in expired:
        _, uid, fid, _ = _MEMORY_GRACE.pop(k)
        s = _FAMILY_INDEX.get((uid, fid))
        if s is not None:
            s.discard(k)
            if not s:
                _FAMILY_INDEX.pop((uid, fid), None)


def lookup_refresh_grace(
    *,
    old_token: str,
    ip_prefix: str | None,
) -> dict[str, Any] | None:
    if settings.REFRESH_GRACE_SECONDS <= 0:
        return None
    cipher = _grace_cipher()
    if cipher is None:
        return None
    old_hash = sha256_hex(old_token)
    sealed: bytes | None = None
    client = _redis_client()
    if client is not None:
        try:
            raw = client.get(_redis_key(old_hash))
            if raw is not None:
                sealed = bytes(raw)
        except Exception as exc:
            logger.warning("Redis lookup_refresh_grace failed: %s", exc)
            sealed = None
    if sealed is None:
        now = time.monotonic()
        with _LOCK:
            _purge_expired_locked(now)
            item = _MEMORY_GRACE.get(old_hash)
            if item is not None:
                sealed = item[3]
    if sealed is None:
        return None
    try:
        data = json.loads(cipher.decrypt(sealed).decode("utf-8"))
    except (InvalidToken, ValueError, TypeError):
        return None
    expected_ip = data.get("ip_prefix")
    if bool(expected_ip) != bool(ip_prefix):
        return None
    if expected_ip and not hmac.compare_digest(str(expected_ip), str(ip_prefix)):
        return None
    return data


def invalidate_family_grace(user_id: int, family_id: Any) -> None:
    fid = str(family_id)
    client = _redis_client()
    if client is not None:
        try:
            fkey = _family_key(user_id, fid)
            keys = list(client.smembers(fkey) or [])
            if keys:
                client.delete(*keys)
            client.delete(fkey)
        except Exception as exc:
            logger.warning("Redis invalidate_family_grace failed: %s", exc)
    with _LOCK:
        hashes = _FAMILY_INDEX.pop((user_id, fid), set())
        for h in hashes:
            _MEMORY_GRACE.pop(h, None)
