"""Isolated internal system Admin routes (/api/v2/admin/*)."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.crud.v2.admin_ops import (
    build_admin_overview,
    list_admin_hubs,
    list_admin_users,
    revoke_all_user_sessions,
    to_admin_user_read,
    validate_ota_dispatch,
)
from app.crud.v2.push import deactivate_session_push_targets
from app.crud.v2.session_audit import append_audit
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import LumoHub
from app.routes.v2._deps import V2ApiError, client_ip, get_current_v2_user, mask_ip
from app.routes.v2._hub_helpers import build_sync_config, clear_hub_household_data, sync_hub_released
from app.schemas.v2.admin_ops import (
    AdminHubRead,
    AdminHubUnclaimResponse,
    AdminOtaDispatchRequest,
    AdminOtaDispatchResponse,
    AdminOverviewRead,
    AdminUserPatch,
    AdminUserRead,
)
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(prefix="/admin", tags=["v2-admin"])


def require_v2_admin(user: User = Depends(get_current_v2_user)) -> User:
    if user.role != "admin":
        raise V2ApiError(403, "ADMIN_REQUIRED", "Chỉ quản trị viên hệ thống mới có quyền truy cập.")
    return user


@router.get("/overview", response_model=AdminOverviewRead)
def get_admin_overview(
    _: User = Depends(require_v2_admin),
    db: Session = Depends(get_db),
):
    return build_admin_overview(db, datetime.now(timezone.utc))


@router.get("/users", response_model=list[AdminUserRead])
def get_admin_users(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    q: str | None = Query(None, max_length=100),
    _: User = Depends(require_v2_admin),
    db: Session = Depends(get_db),
):
    return list_admin_users(db, datetime.now(timezone.utc), limit=limit, offset=offset, q=q)


@router.patch("/users/{uid}", response_model=AdminUserRead)
async def patch_admin_user(
    uid: int,
    body: AdminUserPatch,
    request: Request,
    admin: User = Depends(require_v2_admin),
    db: Session = Depends(get_db),
):
    target = db.scalar(select(User).where(User.id == uid).with_for_update())
    if target is None:
        raise V2ApiError(404, "USER_NOT_FOUND", "Không tìm thấy tài khoản.")
    if uid == admin.id and (body.is_active is False or (body.role is not None and body.role != "admin")):
        raise V2ApiError(409, "CANNOT_MODIFY_OWN_ADMIN_ACCESS", "Không thể tự khóa hoặc tự hạ quyền tài khoản đang dùng.")

    now = datetime.now(timezone.utc)
    revoked_sessions = 0
    if body.role is not None:
        target.role = body.role
    if body.is_active is not None:
        target.is_active = body.is_active
        if not body.is_active:
            revoked_sessions = revoke_all_user_sessions(db, user_id=target.id, now=now)
            deactivate_session_push_targets(db, user_id=target.id, now=now)

    append_audit(
        db,
        "ADMIN_USER_UPDATED",
        actor_user_id=admin.id,
        ip_masked=mask_ip(client_ip(request)),
        metadata={
            "target_user_id": target.id,
            "role": target.role,
            "is_active": bool(target.is_active),
            "revoked_sessions": revoked_sessions,
        },
    )
    db.commit()
    db.refresh(target)
    if body.is_active is False:
        await ws_manager_v2.revoke_user_sessions(target.id)
    return to_admin_user_read(db, target, now)


@router.get("/hubs", response_model=list[AdminHubRead])
def get_admin_hubs(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    _: User = Depends(require_v2_admin),
    db: Session = Depends(get_db),
):
    return list_admin_hubs(db, datetime.now(timezone.utc), limit=limit, offset=offset)


@router.post("/hubs/{hub_id}/unclaim", response_model=AdminHubUnclaimResponse)
async def force_unclaim_hub(
    hub_id: int,
    request: Request,
    admin: User = Depends(require_v2_admin),
    db: Session = Depends(get_db),
):
    hub = db.scalar(select(LumoHub).where(LumoHub.id == hub_id).with_for_update())
    if hub is None:
        raise V2ApiError(404, "HUB_NOT_FOUND", "Không tìm thấy thiết bị Hub.")
    if hub.household_id is None:
        raise V2ApiError(409, "HUB_NOT_CLAIMED", "Thiết bị Hub hiện chưa gắn với hộ gia đình nào.")

    old_hh = hub.household_id
    clear_hub_household_data(db, hub)
    hub.household_id = None
    hub.claimed_at = None
    sync_msg = build_sync_config(db, hub)
    append_audit(
        db,
        "ADMIN_HUB_FORCE_UNCLAIMED",
        actor_user_id=admin.id,
        household_id=old_hh,
        hub_id=hub.id,
        ip_masked=mask_ip(client_ip(request)),
        metadata={"serial_code": hub.serial_code, "previous_household_id": old_hh},
    )
    db.commit()
    await sync_hub_released(hub_id, old_hh, sync_msg)
    return AdminHubUnclaimResponse(status="unclaimed", hub_id=hub_id, previous_household_id=old_hh)


@router.post("/hubs/{hub_id}/ota-update", response_model=AdminOtaDispatchResponse)
async def dispatch_hub_ota(
    hub_id: int,
    body: AdminOtaDispatchRequest,
    request: Request,
    admin: User = Depends(require_v2_admin),
    db: Session = Depends(get_db),
):
    hub = db.get(LumoHub, hub_id)
    if hub is None:
        raise V2ApiError(404, "HUB_NOT_FOUND", "Không tìm thấy thiết bị Hub.")

    try:
        clean_url, clean_ver, clean_sha = validate_ota_dispatch(
            body.url, body.version, body.sha256, current_version=hub.firmware_version
        )
    except ValueError as exc:
        code = str(exc)
        status_code = 409 if code == "OTA_DOWNGRADE_REJECTED" else 422
        messages = {
            "OTA_URL_INVALID": "URL firmware OTA phải dùng HTTPS hợp lệ.",
            "OTA_VERSION_INVALID": "Phiên bản firmware phải theo chuẩn semver.",
            "OTA_DOWNGRADE_REJECTED": "Không cho phép hạ hoặc nạp lại cùng phiên bản firmware.",
            "OTA_SHA256_INVALID": "Mã SHA-256 firmware phải gồm đúng 64 ký tự hex.",
        }
        raise V2ApiError(status_code, code, messages.get(code, "Gói OTA không hợp lệ.")) from exc

    if not await ws_manager_v2.is_hub_connected_async(hub.id):
        raise V2ApiError(409, "HUB_OFFLINE", "Thiết bị Hub hiện đang ngoại tuyến, không thể gửi lệnh OTA.")

    ota_frame: dict = {"type": "ota_update", "url": clean_url, "version": clean_ver, "sha256": clean_sha}
    if body.signature_b64:
        ota_frame["signature_b64"] = body.signature_b64.strip()
    sent = await ws_manager_v2.send_to_hub(hub.id, ota_frame)
    if not sent:
        raise V2ApiError(409, "HUB_OFFLINE", "Thiết bị Hub hiện đang ngoại tuyến, không thể gửi lệnh OTA.")

    append_audit(
        db,
        "ADMIN_OTA_DISPATCHED",
        actor_user_id=admin.id,
        household_id=hub.household_id,
        hub_id=hub.id,
        ip_masked=mask_ip(client_ip(request)),
        metadata={
            "serial_code": hub.serial_code,
            "current_version": hub.firmware_version,
            "target_version": clean_ver,
            "url": clean_url,
            "sha256": clean_sha,
        },
    )
    db.commit()
    return AdminOtaDispatchResponse(
        status="dispatched",
        hub_id=hub.id,
        version=clean_ver,
        url=clean_url,
        sha256=clean_sha,
    )
