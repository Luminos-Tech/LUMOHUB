"""Shared dependencies, rate limiters, error envelopes, and HMAC verification for /api/v2."""
from __future__ import annotations

import asyncio
import ipaddress
import logging
import secrets
import threading
import time
from collections import deque
from datetime import datetime, timezone
from typing import Callable
from uuid import UUID

from fastapi import Depends, FastAPI, Request
from fastapi.exception_handlers import http_exception_handler, request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings

logger = logging.getLogger(__name__)
from app.core.db_roles import PostgresNonceStore
from app.core.security import decode_token
from app.core.security_v2 import (
    HubAuthError, ProxyTokenError, SecretCryptoError, SecurityError,
    WsAuthError, WsTicketError, decrypt_device_secret, nonce_store,
    parse_hub_headers, verify_hub_signature, verify_internal_proxy_token,
)
from app.crud.v2.household import require_household_access, require_member
from app.crud.v2.session_audit import append_audit, is_session_family_active
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import LumoHub


class V2ApiError(Exception):
    def __init__(self, status_code: int, code: str, message: str):
        self.status_code = status_code
        self.code = code
        self.message = message
        super().__init__(code)


def _new_request_id() -> str:
    return f"req_{secrets.token_hex(8)}"


def error_payload(code: str, message: str, request_id: str | None = None) -> dict:
    return {"error": {"code": code, "message": message, "request_id": request_id or _new_request_id()}}


def _security_error_response(exc: SecurityError) -> JSONResponse:
    mapping = {
        HubAuthError: (401, "HUB_AUTH_FAILED", "Xác thực thiết bị thất bại."),
        ProxyTokenError: (403, "INTERNAL_PROXY_FORBIDDEN", "Yêu cầu proxy nội bộ không hợp lệ."),
        WsTicketError: (401, "WS_TICKET_INVALID", "Vé kết nối thời gian thực không hợp lệ hoặc đã hết hạn."),
        WsAuthError: (401, "WS_AUTH_FAILED", "Xác thực WebSocket thất bại."),
        SecretCryptoError: (500, "INTERNAL_ERROR", "Lỗi xử lý bảo mật hệ thống."),
    }
    for exc_type, (status_code, code, msg) in mapping.items():
        if isinstance(exc, exc_type):
            return JSONResponse(status_code=status_code, content=error_payload(code, msg))
    return JSONResponse(status_code=exc.http_status, content=error_payload(exc.code, "Yêu cầu không hợp lệ."))


def register_v2_exception_handlers(app: FastAPI) -> None:
    if getattr(app.state, "v2_handlers_registered", False):
        return
    app.state.v2_handlers_registered = True

    @app.exception_handler(V2ApiError)
    async def _v2_api_error_handler(_: Request, exc: V2ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=error_payload(exc.code, exc.message))

    @app.exception_handler(SecurityError)
    async def _security_error_handler(_: Request, exc: SecurityError) -> JSONResponse:
        return _security_error_response(exc)

    @app.exception_handler(RequestValidationError)
    async def _validation_handler(request: Request, exc: RequestValidationError):
        if request.url.path.startswith("/api/v2"):
            return JSONResponse(status_code=422, content=error_payload("VALIDATION_ERROR", "Dữ liệu gửi lên không đúng định dạng."))
        return await request_validation_exception_handler(request, exc)

    @app.exception_handler(StarletteHTTPException)
    async def _http_exc_handler(request: Request, exc: StarletteHTTPException):
        if request.url.path.startswith("/api/v2"):
            code_map = {401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 429: "RATE_LIMITED"}
            code = code_map.get(exc.status_code, "HTTP_ERROR")
            msg = exc.detail if isinstance(exc.detail, str) else "Có lỗi xảy ra khi xử lý yêu cầu."
            return JSONResponse(status_code=exc.status_code, content=error_payload(code, msg))
        return await http_exception_handler(request, exc)


class SlidingWindowLimiter:
    def __init__(
        self,
        clock: Callable[[], float] = time.monotonic,
        max_keys: int = 20_000,
        *,
        namespace: str = "default",
        use_redis: bool = True,
    ):
        self._clock = clock
        self._max_keys = max_keys
        self._namespace = namespace
        self._use_redis = use_redis
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = {}

    def _redis_limiter(self):
        if not self._use_redis or not settings.REDIS_URL.strip():
            return None
        from app.services.v2.redis_state import RedisSlidingWindowLimiter, get_sync_redis

        client = get_sync_redis(settings.REDIS_URL)
        if client is None:
            return None
        return RedisSlidingWindowLimiter(client, prefix=f"{settings.REDIS_KEY_PREFIX}:rl:{self._namespace}")

    def allow(self, key: str, limit: int, window_seconds: float, *, record: bool = True) -> bool:
        rl = self._redis_limiter()
        if rl is not None:
            try:
                return rl.allow(key, limit, window_seconds, record=record)
            except RedisError as exc:
                logger.warning("Redis rate limiter fallback (%s): %s", self._namespace, exc)
        cutoff = self._clock() - window_seconds
        with self._lock:
            if len(self._hits) >= self._max_keys and key not in self._hits:
                for k in [k for k, q in self._hits.items() if not q or q[-1] <= cutoff]:
                    del self._hits[k]
                while len(self._hits) >= self._max_keys:
                    oldest_key = min(
                        self._hits.items(),
                        key=lambda item: item[1][-1] if item[1] else float("-inf"),
                    )[0]
                    del self._hits[oldest_key]
            q = self._hits.setdefault(key, deque())
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                return False
            if record:
                q.append(cutoff + window_seconds)
            return True

    def count(self, key: str, window_seconds: float) -> int:
        rl = self._redis_limiter()
        if rl is not None:
            try:
                return rl.count(key, window_seconds)
            except RedisError:
                pass
        cutoff = self._clock() - window_seconds
        with self._lock:
            q = self._hits.get(key)
            if not q:
                return 0
            while q and q[0] <= cutoff:
                q.popleft()
            return len(q)

    def reset(self, key: str) -> None:
        rl = self._redis_limiter()
        if rl is not None:
            try:
                rl.reset(key)
            except RedisError:
                pass
        with self._lock:
            self._hits.pop(key, None)


time_limiter = SlidingWindowLimiter(namespace="time")
login_fail_limiter = SlidingWindowLimiter(namespace="login")
register_limiter = SlidingWindowLimiter(namespace="register")
hub_audio_limiter = SlidingWindowLimiter(namespace="hub_audio")
speak_now_limiter = SlidingWindowLimiter(namespace="speak_now")
voice_upload_limiter = SlidingWindowLimiter(namespace="voice_upload")
hub_auth_limiter = SlidingWindowLimiter(namespace="hub_auth")
join_fail_limiter = SlidingWindowLimiter(namespace="join")
claim_fail_limiter = SlidingWindowLimiter(namespace="claim")
org_member_limiter = SlidingWindowLimiter(namespace="org_member")
push_reg_limiter = SlidingWindowLimiter(namespace="push_reg")
ws_ticket_limiter = SlidingWindowLimiter(namespace="ws_ticket")
password_change_limiter = SlidingWindowLimiter(namespace="pw_change")
org_create_limiter = SlidingWindowLimiter(namespace="org_create")
self_test_limiter = SlidingWindowLimiter(namespace="self_test")


_TRUSTED_PROXY_NETWORKS = (
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
)


def _is_trusted_proxy_host(host: str) -> bool:
    if host in {"unknown", "testclient"}:
        return True
    try:
        addr = ipaddress.ip_address(host)
        return any(addr in net for net in _TRUSTED_PROXY_NETWORKS)
    except ValueError:
        return False


def client_ip(request: Request) -> str:
    host = request.client.host if (request.client and request.client.host) else "unknown"
    proxy_hdr = request.headers.get("x-internal-proxy-token")
    xff = request.headers.get("x-forwarded-for")
    if proxy_hdr and xff and _is_trusted_proxy_host(host):
        try:
            verify_internal_proxy_token(proxy_hdr)
        except Exception:
            return host
        for part in reversed(xff.split(",")):
            cand = part.strip()
            try:
                return str(ipaddress.ip_address(cand))
            except ValueError:
                continue
    return host


def mask_ip(ip: str | None) -> str | None:
    if not ip or ip == "unknown":
        return None
    if "." in ip:
        parts = ip.split(".")
        if len(parts) == 4:
            return ".".join(parts[:3] + ["0"])
    if ":" in ip:
        return ":".join(ip.split(":")[:3]) + "::"
    return ip[:45]


def require_member_or_403(db: Session, household_id: int, user_id: int, *, owner: bool = False, lock: bool = False):
    try:
        return require_member(db, household_id, user_id, owner=owner, lock=lock)
    except PermissionError as exc:
        raise V2ApiError(403, "HOUSEHOLD_FORBIDDEN", "Bạn không có quyền thực hiện thao tác này trong hộ gia đình.") from exc


def require_household_access_or_403(
    db: Session, household_id: int, user_id: int, *, level: str = "care", allow_org: bool = True, lock: bool = False
):
    try:
        return require_household_access(db, household_id, user_id, level=level, allow_org=allow_org, lock=lock)
    except PermissionError as exc:
        raise V2ApiError(403, "HOUSEHOLD_FORBIDDEN", "Bạn không có quyền thực hiện thao tác này trong hộ gia đình.") from exc


def get_current_v2_user(request: Request, db: Session = Depends(get_db)) -> User:
    proxy_hdr = request.headers.get("x-internal-proxy-token")
    if proxy_hdr is not None:
        verify_internal_proxy_token(proxy_hdr)

    auth_hdr = request.headers.get("authorization", "")
    token: str | None = None
    if auth_hdr.lower().startswith("bearer "):
        token = auth_hdr[7:].strip()
    elif "lumo_access_token" in request.cookies:
        verify_internal_proxy_token(proxy_hdr)
        token = request.cookies.get("lumo_access_token")

    if not token:
        raise V2ApiError(401, "UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.")
    payload = decode_token(token)
    if not payload or payload.get("type") != "access" or not payload.get("sub") or not payload.get("sid"):
        raise V2ApiError(401, "UNAUTHORIZED", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.")
    try:
        user_id = int(payload["sub"])
        session_family_id = UUID(str(payload["sid"]))
    except (TypeError, ValueError) as exc:
        raise V2ApiError(401, "UNAUTHORIZED", "Phiên đăng nhập không hợp lệ.") from exc
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise V2ApiError(401, "UNAUTHORIZED", "Tài khoản không tồn tại hoặc đã bị khóa.")
    if not is_session_family_active(db, user_id=user.id, family_id=session_family_id, now=datetime.now(timezone.utc)):
        raise V2ApiError(401, "SESSION_REVOKED", "Phiên đăng nhập đã kết thúc, vui lòng đăng nhập lại.")
    request.state.session_family_id = session_family_id
    return user


def get_nonce_store_for_bind(bind):
    if settings.REDIS_URL.strip():
        from app.services.v2.redis_state import RedisNonceStore, get_sync_redis

        client = get_sync_redis(settings.REDIS_URL)
        if client is not None:
            return RedisNonceStore(client, prefix=settings.REDIS_KEY_PREFIX), 0
    if bind is not None and bind.dialect.name == "postgresql":
        return PostgresNonceStore(bind), 0
    return nonce_store, None


def _verify_hub_hmac_sync(
    db: Session,
    *,
    method: str,
    path: str,
    headers_map,
    raw_body: bytes,
    ip: str,
    ip_masked: str | None,
) -> int:
    if not hub_auth_limiter.allow(f"ip:{ip}", 240, 60):
        raise V2ApiError(429, "RATE_LIMITED", "Thiết bị đang gửi quá nhanh, vui lòng thử lại sau.")
    hub_id: int | None = None
    household_id: int | None = None
    try:
        headers = parse_hub_headers(headers_map)
        if not hub_auth_limiter.allow(f"device:{ip}:{headers.serial}", 90, 60):
            raise V2ApiError(429, "RATE_LIMITED", "Thiết bị đang gửi quá nhanh, vui lòng thử lại sau.")
        hub = db.scalar(select(LumoHub).where(LumoHub.serial_code == headers.serial))
        if hub is None:
            raise HubAuthError("HUB_NOT_FOUND")
        hub_id, household_id = hub.id, hub.household_id
        secret = decrypt_device_secret(hub.device_secret_enc, hub.serial_code)
        store, boot_floor = get_nonce_store_for_bind(db.get_bind())
        verify_hub_signature(
            secret=secret,
            method=method,
            path=path,
            headers=headers,
            body=raw_body,
            store=store,
            boot_floor=boot_floor,
        )
        return hub.id
    except (HubAuthError, SecretCryptoError) as exc:
        if hub_id is not None:
            append_audit(db, "HUB_AUTH_FAILED", household_id=household_id, hub_id=hub_id, ip_masked=ip_masked)
            db.commit()
        raise V2ApiError(401, "HUB_AUTH_FAILED", "Xác thực thiết bị thất bại.") from exc


def _verify_hub_hmac_isolated(bind, **kwargs) -> int:
    factory = sessionmaker(autocommit=False, autoflush=False, bind=bind)
    with factory() as auth_db:
        return _verify_hub_hmac_sync(auth_db, **kwargs)


async def verify_hub_hmac(request: Request, db: Session = Depends(get_db)) -> tuple[LumoHub, bytes]:
    ip = client_ip(request)
    ip_masked = mask_ip(ip)
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 1024 * 1024:
            raise V2ApiError(413, "PAYLOAD_TOO_LARGE", "Dữ liệu gửi lên vượt quá 1 MB.")
        body.extend(chunk)
    raw_body = bytes(body)
    path = request.url.path + (f"?{request.url.query}" if request.url.query else "")
    headers_map = dict(request.headers)
    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "sqlite":
        hub_id = _verify_hub_hmac_sync(
            db,
            method=request.method,
            path=path,
            headers_map=headers_map,
            raw_body=raw_body,
            ip=ip,
            ip_masked=ip_masked,
        )
        hub = db.get(LumoHub, hub_id)
    else:
        hub_id = await asyncio.to_thread(
            _verify_hub_hmac_isolated,
            bind,
            method=request.method,
            path=path,
            headers_map=headers_map,
            raw_body=raw_body,
            ip=ip,
            ip_masked=ip_masked,
        )
        hub = await asyncio.to_thread(db.get, LumoHub, hub_id)
    if hub is None:
        raise V2ApiError(401, "HUB_AUTH_FAILED", "Xác thực thiết bị thất bại.")
    return hub, raw_body
