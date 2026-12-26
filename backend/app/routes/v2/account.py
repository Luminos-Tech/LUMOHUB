"""Account profile and password management routes (/api/v2/auth/me, /change-password)."""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security_v2 import hash_password, verify_and_lazy_rehash
from app.crud.v2.push import deactivate_session_push_targets
from app.crud.v2.session_audit import append_audit, revoke_family
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import UserSessionV2
from app.routes.v2._deps import V2ApiError, client_ip, get_current_v2_user, mask_ip, password_change_limiter
from app.schemas.v2.auth import PasswordChange, PasswordChangeResponse, ProfileUpdate
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(prefix="/auth", tags=["v2-auth"])


@router.patch("/me")
def update_me(
    body: ProfileUpdate,
    request: Request,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    clean_name = body.full_name.strip()
    if not clean_name:
        raise V2ApiError(422, "VALIDATION_ERROR", "Vui lòng nhập họ và tên.")
    clean_phone = (body.phone or "").strip() or None

    user.full_name = clean_name
    user.phone = clean_phone
    append_audit(
        db,
        "PROFILE_UPDATED",
        actor_user_id=user.id,
        ip_masked=mask_ip(client_ip(request)),
    )
    db.commit()
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "phone": user.phone,
        "role": user.role,
    }


def _apply_password_change_sync(
    db: Session,
    *,
    user: User,
    new_password_hash: str,
    revoke_other_sessions: bool,
    current_sid,
    ip_masked: str | None,
    now: datetime,
) -> list:
    user.password_hash = new_password_hash
    revoked_fids: list = []
    if revoke_other_sessions:
        q = select(UserSessionV2.family_id).where(
            UserSessionV2.user_id == user.id,
            UserSessionV2.revoked_at.is_(None),
            UserSessionV2.expires_at > now,
        )
        if current_sid is not None:
            q = q.where(UserSessionV2.family_id != current_sid)
        revoked_fids = list(dict.fromkeys(db.scalars(q).all()))
        for fid in revoked_fids:
            revoke_family(db, family_id=fid, user_id=user.id, now=now)
        deactivate_session_push_targets(db, user_id=user.id, family_ids=revoked_fids, now=now)

    append_audit(
        db,
        "PASSWORD_CHANGED",
        actor_user_id=user.id,
        ip_masked=ip_masked,
        metadata={"revoked_other_sessions": len(revoked_fids)},
    )
    db.commit()
    return revoked_fids


def _record_password_failure_sync(db: Session, *, user_id: int, ip_masked: str | None) -> None:
    append_audit(db, "PASSWORD_CHANGE_FAILED", actor_user_id=user_id, ip_masked=ip_masked)
    db.commit()


@router.post("/change-password", response_model=PasswordChangeResponse)
async def change_password(
    body: PasswordChange,
    request: Request,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    ip_raw = client_ip(request)
    ip_masked = mask_ip(ip_raw)
    rl_key = f"pw_chg:{user.id}:{ip_raw}"
    allowed = await asyncio.to_thread(password_change_limiter.allow, rl_key, 5, 900.0, record=False)
    if not allowed:
        raise V2ApiError(429, "RATE_LIMITED", "Thử đổi mật khẩu quá nhiều lần. Vui lòng đợi 15 phút.")

    ok, _ = await asyncio.to_thread(verify_and_lazy_rehash, body.current_password, user.password_hash)
    if not ok:
        await asyncio.to_thread(password_change_limiter.allow, rl_key, 5, 900.0, record=True)
        await asyncio.to_thread(_record_password_failure_sync, db, user_id=user.id, ip_masked=ip_masked)
        raise V2ApiError(401, "INVALID_CREDENTIALS", "Mật khẩu hiện tại không đúng.")
    await asyncio.to_thread(password_change_limiter.reset, rl_key)
    if len(body.new_password.strip()) < 8:
        raise V2ApiError(422, "VALIDATION_ERROR", "Mật khẩu mới cần tối thiểu 8 ký tự.")

    new_hash = await asyncio.to_thread(hash_password, body.new_password)
    now = datetime.now(timezone.utc)
    current_sid = getattr(request.state, "session_family_id", None)
    revoked_fids = await asyncio.to_thread(
        _apply_password_change_sync,
        db,
        user=user,
        new_password_hash=new_hash,
        revoke_other_sessions=body.revoke_other_sessions,
        current_sid=current_sid,
        ip_masked=ip_masked,
        now=now,
    )

    for fid in revoked_fids:
        await ws_manager_v2.revoke_family_session_async(user.id, str(fid))

    return PasswordChangeResponse(status="ok", revoked_sessions=len(revoked_fids))
