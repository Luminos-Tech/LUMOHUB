"""Authentication, session rotation, BFF cookie, and WS ticket routes (/api/v2/auth/*)."""
from __future__ import annotations

import asyncio
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, decode_token
from app.core.security_v2 import (
    hash_password,
    issue_ws_ticket,
    sha256_hex,
    verify_internal_proxy_token,
    verify_password_constant_time,
)
from app.crud.v2.push import deactivate_session_push_targets
from app.crud.v2.session_audit import append_audit, create_session, revoke_family, rotate_session
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import UserSessionV2
from app.routes.v2._deps import (
    V2ApiError,
    client_ip,
    error_payload,
    get_current_v2_user,
    login_fail_limiter,
    mask_ip,
    register_limiter,
    ws_ticket_limiter,
)
from app.schemas.v2.auth import Login, Refresh, Register, Tokens, WsTicket
from app.services.v2.refresh_grace import invalidate_family_grace, store_refresh_grace
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(prefix="/auth", tags=["v2-auth"])

ACCESS_COOKIE = "lumo_access_token"
REFRESH_COOKIE = "lumo_refresh_token"
LOGIN_WINDOW_SECONDS = 15 * 60
LOGIN_MAX_FAILURES = 5
LOGIN_IP_MAX_FAILURES = 20
LOGIN_EMAIL_MAX_FAILURES = 10


def _has_valid_proxy_header(request: Request) -> bool:
    proxy_hdr = request.headers.get("x-internal-proxy-token")
    if proxy_hdr is None:
        return False
    verify_internal_proxy_token(proxy_hdr)
    return True


def _issue_access_token(user: User, session_or_family: UserSessionV2 | UUID) -> str:
    fid = session_or_family.family_id if isinstance(session_or_family, UserSessionV2) else session_or_family
    return create_access_token({"sub": str(user.id), "role": user.role, "sid": str(fid)})


def _set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    common = {"httponly": True, "samesite": "strict", "secure": settings.is_production, "path": "/"}
    response.set_cookie(ACCESS_COOKIE, access_token, max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60, **common)
    response.set_cookie(REFRESH_COOKIE, refresh_token, max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400, **common)


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(ACCESS_COOKIE, path="/")
    response.delete_cookie(REFRESH_COOKIE, path="/")


def _extract_logout_access_token(request: Request) -> str | None:
    proxy_hdr = request.headers.get("x-internal-proxy-token")
    if proxy_hdr is not None:
        verify_internal_proxy_token(proxy_hdr)
    auth_hdr = request.headers.get("authorization", "")
    if auth_hdr.lower().startswith("bearer "):
        return auth_hdr[7:].strip() or None
    if ACCESS_COOKIE in request.cookies:
        verify_internal_proxy_token(proxy_hdr)
        return request.cookies.get(ACCESS_COOKIE)
    return None


@router.post("/register", response_model=Tokens, status_code=status.HTTP_201_CREATED)
def register(body: Register, request: Request, response: Response, db: Session = Depends(get_db)):
    if not register_limiter.allow(f"reg:ip:{client_ip(request)}", 10, 900.0):
        raise V2ApiError(429, "RATE_LIMITED", "Đăng ký quá nhiều lần từ địa chỉ này. Vui lòng đợi 15 phút.")
    use_cookie = _has_valid_proxy_header(request)
    email = body.email.strip().lower()
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise V2ApiError(409, "EMAIL_EXISTS", "Email này đã được đăng ký.")

    user = User(email=email, full_name=body.full_name.strip(), password_hash=hash_password(body.password), role="user", is_active=True)
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise V2ApiError(409, "EMAIL_EXISTS", "Email này đã được đăng ký.") from exc

    now = datetime.now(timezone.utc)
    refresh_raw = secrets.token_urlsafe(48)
    ip_masked = mask_ip(client_ip(request))
    session = create_session(
        db,
        user_id=user.id,
        token=refresh_raw,
        platform=body.platform,
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        device_name=body.device_name,
        ip_prefix=ip_masked,
    )
    append_audit(db, "USER_REGISTERED", actor_user_id=user.id, ip_masked=ip_masked)
    db.commit()
    return _token_response(response, user, session, refresh_raw, use_cookie)


@router.post("/login", response_model=Tokens)
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    use_cookie = _has_valid_proxy_header(request)
    email = body.email.strip().lower()
    ip_raw = client_ip(request)
    ip_masked = mask_ip(ip_raw)
    pair_key, ip_key, email_key = f"login:{email}:{ip_raw}", f"login_ip:{ip_raw}", f"login_email:{email}"

    if (
        not login_fail_limiter.allow(pair_key, LOGIN_MAX_FAILURES, LOGIN_WINDOW_SECONDS, record=False)
        or not login_fail_limiter.allow(ip_key, LOGIN_IP_MAX_FAILURES, LOGIN_WINDOW_SECONDS, record=False)
        or not login_fail_limiter.allow(email_key, LOGIN_EMAIL_MAX_FAILURES, LOGIN_WINDOW_SECONDS, record=False)
    ):
        raise V2ApiError(429, "RATE_LIMITED", "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi 15 phút.")

    user = db.scalar(select(User).where(User.email == email))
    ok, new_hash = verify_password_constant_time(body.password, user.password_hash if user else None)
    if not ok or user is None or not user.is_active:
        login_fail_limiter.allow(pair_key, LOGIN_MAX_FAILURES, LOGIN_WINDOW_SECONDS, record=True)
        login_fail_limiter.allow(ip_key, LOGIN_IP_MAX_FAILURES, LOGIN_WINDOW_SECONDS, record=True)
        login_fail_limiter.allow(email_key, LOGIN_EMAIL_MAX_FAILURES, LOGIN_WINDOW_SECONDS, record=True)
        append_audit(db, "LOGIN_FAILED", actor_user_id=user.id if user else None, ip_masked=ip_masked, metadata={"email": email})
        db.commit()
        raise V2ApiError(401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.")

    login_fail_limiter.reset(pair_key)
    login_fail_limiter.reset(email_key)
    if new_hash:
        user.password_hash = new_hash

    now = datetime.now(timezone.utc)
    refresh_raw = secrets.token_urlsafe(48)
    session = create_session(
        db,
        user_id=user.id,
        token=refresh_raw,
        platform=body.platform,
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        device_name=body.device_name,
        ip_prefix=ip_masked,
    )
    append_audit(db, "LOGIN_SUCCESS", actor_user_id=user.id, ip_masked=ip_masked)
    db.commit()
    return _token_response(response, user, session, refresh_raw, use_cookie)


def _token_response(response: Response, user: User, session_or_family: UserSessionV2 | UUID, refresh_token: str, use_cookie: bool) -> Tokens:
    access_token = _issue_access_token(user, session_or_family)
    if use_cookie:
        _set_auth_cookies(response, access_token, refresh_token)
        return Tokens(access_token=access_token, refresh_token=None)
    return Tokens(access_token=access_token, refresh_token=refresh_token)


def _refresh_sync(
    db: Session,
    *,
    token: str,
    replacement: str,
    now: datetime,
    ip_masked: str | None,
):
    result = rotate_session(
        db,
        token=token,
        replacement=replacement,
        now=now,
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        ip_prefix=ip_masked,
    )
    if result.status == "grace" and result.user_id is not None and result.family_id is not None and result.replacement_token:
        user = db.get(User, result.user_id)
        if user is None or not user.is_active:
            raise V2ApiError(401, "UNAUTHORIZED", "Tài khoản không khả dụng.")
        return "grace", user, result.family_id, result.replacement_token
    if result.status == "reuse":
        if result.user_id is not None and result.family_id is not None:
            deactivate_session_push_targets(db, user_id=result.user_id, family_ids=[result.family_id], now=now)
        db.commit()
        return "reuse", result.user_id, result.family_id, None
    if result.status != "rotated" or result.session is None:
        raise V2ApiError(401, "INVALID_REFRESH_TOKEN", "Phiên đăng nhập đã hết hạn.")

    user = db.get(User, result.session.user_id)
    if user is None or not user.is_active:
        raise V2ApiError(401, "UNAUTHORIZED", "Tài khoản không khả dụng.")

    if settings.REFRESH_GRACE_SECONDS > 0:
        store_refresh_grace(
            old_token_hash=sha256_hex(token),
            user_id=result.session.user_id,
            family_id=str(result.session.family_id),
            successor_token_hash=result.session.token_hash,
            replacement_refresh_token=replacement,
            platform=result.session.platform,
            ip_prefix=ip_masked,
            ttl_seconds=settings.REFRESH_GRACE_SECONDS,
        )
    try:
        db.commit()
    except Exception:
        invalidate_family_grace(result.session.user_id, result.session.family_id)
        raise
    return "rotated", user, result.session.family_id, replacement


@router.post("/refresh", response_model=Tokens)
async def refresh_tokens(request: Request, response: Response, body: Refresh | None = None, db: Session = Depends(get_db)):
    use_cookie = False
    token = body.refresh_token if body and body.refresh_token else None
    if token is None and REFRESH_COOKIE in request.cookies:
        verify_internal_proxy_token(request.headers.get("x-internal-proxy-token"))
        token = request.cookies.get(REFRESH_COOKIE)
        use_cookie = True
    elif request.headers.get("x-internal-proxy-token") is not None:
        verify_internal_proxy_token(request.headers.get("x-internal-proxy-token"))
        use_cookie = True

    if not token:
        raise V2ApiError(401, "INVALID_REFRESH_TOKEN", "Thiếu mã làm mới phiên đăng nhập.")

    now = datetime.now(timezone.utc)
    ip_masked = mask_ip(client_ip(request))
    replacement = secrets.token_urlsafe(48)
    status_kind, actor_or_user, fid, final_refresh = await asyncio.to_thread(
        _refresh_sync,
        db,
        token=token,
        replacement=replacement,
        now=now,
        ip_masked=ip_masked,
    )
    if status_kind == "reuse":
        if actor_or_user is not None and fid is not None:
            invalidate_family_grace(actor_or_user, fid)
            await ws_manager_v2.revoke_family_session_async(actor_or_user, str(fid))
        err_resp = JSONResponse(
            status_code=401,
            content=error_payload("REFRESH_TOKEN_REUSE", "Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại."),
        )
        if use_cookie:
            _clear_auth_cookies(err_resp)
        return err_resp
    return _token_response(response, actor_or_user, fid, final_refresh, use_cookie)


def _logout_sync(db: Session, *, refresh_tok: str | None, access_tok: str | None, now: datetime) -> list[tuple[int, str]]:
    revoked_sessions: set[tuple[int, str]] = set()
    if refresh_tok:
        row = db.scalar(select(UserSessionV2).where(UserSessionV2.token_hash == sha256_hex(refresh_tok)))
        if row is not None:
            revoke_family(db, family_id=row.family_id, user_id=row.user_id, now=now)
            deactivate_session_push_targets(db, user_id=row.user_id, family_ids=[row.family_id], now=now)
            revoked_sessions.add((row.user_id, str(row.family_id)))
    if access_tok:
        payload = decode_token(access_tok)
        if payload and payload.get("type") == "access" and payload.get("sub") and payload.get("sid"):
            try:
                uid, fid = int(payload["sub"]), UUID(str(payload["sid"]))
                revoke_family(db, family_id=fid, user_id=uid, now=now)
                deactivate_session_push_targets(db, user_id=uid, family_ids=[fid], now=now)
                revoked_sessions.add((uid, str(fid)))
            except (TypeError, ValueError):
                pass
    if revoked_sessions:
        db.commit()
    return list(revoked_sessions)


@router.post("/logout")
async def logout(request: Request, response: Response, body: Refresh | None = None, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    refresh_tok = body.refresh_token if body and body.refresh_token else None
    if refresh_tok is None and REFRESH_COOKIE in request.cookies:
        verify_internal_proxy_token(request.headers.get("x-internal-proxy-token"))
        refresh_tok = request.cookies.get(REFRESH_COOKIE)
    access_tok = _extract_logout_access_token(request)
    revoked_sessions = await asyncio.to_thread(
        _logout_sync,
        db,
        refresh_tok=refresh_tok,
        access_tok=access_tok,
        now=now,
    )
    for uid, fid in revoked_sessions:
        await ws_manager_v2.revoke_family_session_async(uid, fid)
    _clear_auth_cookies(response)
    return {"status": "ok"}


@router.post("/ws-ticket", response_model=WsTicket)
def create_ws_ticket(request: Request, user: User = Depends(get_current_v2_user)):
    if not ws_ticket_limiter.allow(f"ws_ticket:{user.id}", 30, 60.0):
        raise V2ApiError(429, "RATE_LIMITED", "Yêu cầu kết nối thời gian thực quá nhanh, vui lòng đợi một lát.")
    sid = getattr(request.state, "session_family_id", None)
    extra = {"sid": str(sid)} if sid is not None else {}
    return WsTicket(ticket=issue_ws_ticket(user.id, **extra), expires_in=30)


@router.get("/me")
def get_me(user: User = Depends(get_current_v2_user)):
    return {"id": user.id, "email": user.email, "full_name": user.full_name, "phone": user.phone, "role": user.role}


@router.get("/sessions")
def list_sessions(user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    rows = list(
        db.scalars(
            select(UserSessionV2)
            .where(UserSessionV2.user_id == user.id, UserSessionV2.revoked_at.is_(None), UserSessionV2.expires_at > now)
            .order_by(UserSessionV2.created_at.desc())
        )
    )
    return [
        {"id": r.id, "platform": r.platform, "device_name": r.device_name, "ip_prefix": r.ip_prefix, "created_at": r.created_at.isoformat(), "expires_at": r.expires_at.isoformat()}
        for r in rows
    ]


def _revoke_session_sync(db: Session, *, session_id: int, user_id: int, now: datetime) -> str:
    row = db.scalar(select(UserSessionV2).where(UserSessionV2.id == session_id, UserSessionV2.user_id == user_id))
    if row is None:
        raise V2ApiError(404, "SESSION_NOT_FOUND", "Không tìm thấy phiên đăng nhập.")
    revoke_family(db, family_id=row.family_id, user_id=user_id, now=now)
    deactivate_session_push_targets(db, user_id=user_id, family_ids=[row.family_id], now=now)
    db.commit()
    return str(row.family_id)


@router.delete("/sessions/{session_id}")
async def revoke_session(session_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    fid = await asyncio.to_thread(_revoke_session_sync, db, session_id=session_id, user_id=user.id, now=datetime.now(timezone.utc))
    await ws_manager_v2.revoke_family_session_async(user.id, fid)
    return {"status": "revoked"}
