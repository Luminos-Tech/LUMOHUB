"""Mobile push token registration routes (/api/v2/push/register-mobile & legacy alias)."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.crud.v2.push import delete_mobile_push_token, upsert_mobile_push_token
from app.db.session import get_db
from app.models.user import User
from app.routes.v2._deps import V2ApiError, get_current_v2_user, push_reg_limiter
from app.schemas.v2.push import MobileTokenDelete, MobileTokenRead, MobileTokenRegister

router = APIRouter(tags=["v2-push"])


@router.get("/push/vapid-public-key")
def get_vapid_public_key(_: User = Depends(get_current_v2_user)):
    public_key = (settings.VAPID_PUBLIC_KEY or "").strip() or None
    private_key = (settings.VAPID_PRIVATE_KEY or "").strip()
    return {"public_key": public_key, "enabled": bool(public_key and private_key)}


@router.post("/push/register-mobile", response_model=MobileTokenRead)
@router.post("/push/mobile-token", response_model=MobileTokenRead)
def register_mobile_push_token(
    body: MobileTokenRegister,
    request: Request,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    if not push_reg_limiter.allow(f"mob_push:{user.id}", 20, 60.0):
        raise V2ApiError(429, "RATE_LIMITED", "Thao tác đăng ký thiết bị nhận thông báo quá nhanh.")
    try:
        tok = upsert_mobile_push_token(
            db,
            user_id=user.id,
            session_family_id=request.state.session_family_id,
            platform=body.platform,
            push_token=body.push_token.strip(),
            token_provider=body.token_provider,
            device_name=body.device_name,
            now=datetime.now(timezone.utc),
        )
    except PermissionError as exc:
        raise V2ApiError(409, "PUSH_TOKEN_CONFLICT", "Thiết bị nhận thông báo đang gắn với tài khoản khác.") from exc
    db.commit()
    return MobileTokenRead(
        id=tok.id,
        platform=tok.platform,
        token_provider=tok.token_provider,
        device_name=tok.device_name,
        is_active=bool(tok.is_active),
        status="registered",
    )


@router.delete("/push/register-mobile")
@router.delete("/push/mobile-token")
def unregister_mobile_push_token(
    body: MobileTokenDelete,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    delete_mobile_push_token(db, user_id=user.id, push_token=body.push_token.strip())
    db.commit()
    return {"status": "deleted"}
