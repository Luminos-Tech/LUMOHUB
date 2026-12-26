"""Household, overview, membership, invite, and elder profile routes (/api/v2/households/*, /elders/*)."""
from __future__ import annotations

import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Request, status
from pydantic import Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security_v2 import sha256_hex
from app.crud.v2.household import create_household, list_households, require_household_access
from app.crud.v2.session_audit import append_audit
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import ElderProfile, Household, HouseholdMember, LumoHub, SafetyIncident, VoiceMessage
from app.routes.v2._deps import V2ApiError, client_ip, get_current_v2_user, join_fail_limiter, require_household_access_or_403, require_member_or_403
from app.routes.v2._hub_helpers import build_sync_config, serialize_bands, serialize_checkin_summary, serialize_hub
from app.schemas.v2 import Contract, validate_phone_optional
from app.schemas.v2.household import (
    ElderCreate,
    ElderRead,
    HouseholdCreate,
    HouseholdRead,
    validate_birth_date_optional,
    validate_iana_timezone,
)
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(tags=["v2-households"])


class HouseholdPatch(Contract):
    name: str | None = Field(None, min_length=1, max_length=120)
    address: str | None = Field(None, max_length=255)
    neighbor_name: str | None = Field(None, max_length=150)
    neighbor_phone: str | None = Field(None, max_length=20)
    timezone: str | None = Field(None, max_length=50)
    silence_threshold_hours: int | None = Field(None, ge=4, le=24)
    quiet_hours_enabled: bool | None = None
    quiet_start_time: str | None = Field(None, pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    quiet_end_time: str | None = Field(None, pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    ios_critical_alerts_enabled: bool | None = None

    @field_validator("timezone")
    @classmethod
    def _check_tz(cls, value: str | None) -> str | None:
        return validate_iana_timezone(value) if value is not None else None

    @field_validator("neighbor_phone")
    @classmethod
    def _check_phone(cls, value: str | None) -> str | None:
        return validate_phone_optional(value)


class JoinInvite(Contract):
    invite_code: str = Field(pattern=r"^[0-9]{6}$")
    relationship_label: str | None = Field(None, max_length=60)


class TransferOwner(Contract):
    user_id: int = Field(gt=0)


class ElderPatch(Contract):
    display_name: str | None = Field(None, min_length=1, max_length=80)
    phone: str | None = Field(None, max_length=20)
    birth_date: date | None = None
    gender: str | None = Field(None, pattern=r"^(male|female|other)$")
    mobility_group: str | None = Field(None, pattern=r"^(independent|rehab|assisted)$")

    @field_validator("phone")
    @classmethod
    def _check_phone(cls, value: str | None) -> str | None:
        return validate_phone_optional(value)

    @field_validator("birth_date")
    @classmethod
    def _check_birth_date(cls, value: date | None) -> date | None:
        return validate_birth_date_optional(value)


@router.get("/households", response_model=list[HouseholdRead])
def get_households(user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    return list_households(db, user.id)


@router.post("/households", response_model=HouseholdRead, status_code=status.HTTP_201_CREATED)
def post_household(body: HouseholdCreate, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    household = create_household(db, user.id, name=body.name.strip(), timezone=body.timezone.strip())
    db.commit()
    db.refresh(household)
    return household


@router.patch("/households/{household_id}", response_model=HouseholdRead)
async def patch_household(
    household_id: int, body: HouseholdPatch, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)
):
    require_household_access_or_403(db, household_id, user.id, level="owner", lock=True)
    household = db.get(Household, household_id)
    if household is None:
        raise V2ApiError(404, "HOUSEHOLD_NOT_FOUND", "Không tìm thấy hộ gia đình.")
    updates = body.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(household, field, value)
    household.updated_at = datetime.now(timezone.utc)
    if "ios_critical_alerts_enabled" in updates:
        append_audit(db, "HOUSEHOLD_CRITICAL_ALERTS_UPDATED", actor_user_id=user.id, household_id=household_id, metadata={"enabled": bool(household.ios_critical_alerts_enabled)})
    hub = db.scalar(select(LumoHub).where(LumoHub.household_id == household_id))
    sync_msg = build_sync_config(db, hub, household) if hub is not None else None
    db.commit()
    db.refresh(household)
    if hub is not None and sync_msg is not None:
        await ws_manager_v2.send_to_hub(hub.id, sync_msg)
    return household


@router.get("/households/{household_id}/overview")
def get_overview(household_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_household_access_or_403(db, household_id, user.id, level="read")
    household = db.get(Household, household_id)
    if household is None:
        raise V2ApiError(404, "HOUSEHOLD_NOT_FOUND", "Không tìm thấy hộ gia đình.")
    now = datetime.now(timezone.utc)
    hub = db.scalar(select(LumoHub).where(LumoHub.household_id == household_id))
    hub_data = serialize_hub(hub, now) if hub is not None else None
    bands_data = serialize_bands(db, hub) if hub is not None else []
    today_checkin = serialize_checkin_summary(db, household, now)
    active_inc = db.scalar(
        select(SafetyIncident)
        .where(
            SafetyIncident.household_id == household_id,
            SafetyIncident.status.in_(("open", "checking")),
            SafetyIncident.incident_type.in_(("critical_fall", "soft_fall", "sos_button", "abnormal_silence")),
        )
        .order_by(SafetyIncident.occurred_at.desc())
        .limit(1)
    )
    active_inc_data = None
    if active_inc is not None:
        checker = db.get(User, active_inc.checking_by_user_id) if active_inc.checking_by_user_id else None
        active_inc_data = {
            "id": active_inc.id,
            "incident_type": active_inc.incident_type,
            "severity": active_inc.severity,
            "status": active_inc.status,
            "occurred_at": active_inc.occurred_at.isoformat(),
            "checking_by_user_id": active_inc.checking_by_user_id,
            "checking_by_name": checker.full_name if checker else None,
        }
    if active_inc_data is not None:
        hero_state = "CHECKING_BY_MEMBER" if active_inc_data["status"] == "checking" else "CRITICAL_ALERT"
    elif hub_data is None or not hub_data["is_online"]:
        hero_state = "HUB_OFFLINE"
    elif today_checkin is not None:
        hero_state = "SAFE_CHECKED_IN"
    else:
        hero_state = "PENDING_CHECKIN"

    is_direct_member = (
        db.scalar(
            select(HouseholdMember.id).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id == user.id,
            )
        )
        is not None
    )
    voices = (
        list(db.scalars(select(VoiceMessage).where(VoiceMessage.household_id == household_id).order_by(VoiceMessage.id)))
        if is_direct_member
        else []
    )
    return {
        "household": {"id": household.id, "name": household.name, "timezone": household.timezone},
        "hero_state": hero_state,
        "active_incident": active_inc_data,
        "today_checkin": today_checkin,
        "hub": hub_data,
        "bands": bands_data,
        "quick_voices": [
            {"id": v.id, "slot_key": v.slot_key, "title": v.title, "synced": v.synced_to_hub_at is not None}
            for v in voices
        ],
    }


@router.post("/households/{household_id}/invite")
def create_invite(household_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_member_or_403(db, household_id, user.id, owner=True)
    household = db.get(Household, household_id)
    if household is None:
        raise V2ApiError(404, "HOUSEHOLD_NOT_FOUND", "Không tìm thấy hộ gia đình.")
    code = code_hash = None
    for _ in range(5):
        cand = f"{secrets.randbelow(900000) + 100000:06d}"
        cand_hash = sha256_hex(cand)
        exists = db.scalar(select(Household.id).where(Household.invite_code_hash == cand_hash, Household.id != household_id))
        if exists is None:
            code, code_hash = cand, cand_hash
            break
    if code is None or code_hash is None:
        raise V2ApiError(503, "INVITE_RETRY", "Chưa tạo được mã mời, vui lòng thử lại.")
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    household.invite_code_hash = code_hash
    household.invite_expires_at = expires_at
    append_audit(db, "HOUSEHOLD_INVITE_CREATED", actor_user_id=user.id, household_id=household_id)
    db.commit()
    return {"invite_code": code, "expires_at": expires_at.isoformat()}


@router.post("/households/join", response_model=HouseholdRead)
def join_household(body: JoinInvite, request: Request, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    user_rl = f"join:u:{user.id}"
    ip_rl = f"join:ip:{client_ip(request)}"
    if not join_fail_limiter.allow(user_rl, 5, 900.0, record=False) or not join_fail_limiter.allow(ip_rl, 10, 900.0, record=False):
        raise V2ApiError(429, "RATE_LIMITED", "Thử quá nhiều lần, vui lòng đợi 15 phút.")
    now = datetime.now(timezone.utc)
    household = db.scalar(
        select(Household).where(Household.invite_code_hash == sha256_hex(body.invite_code)).with_for_update()
    )
    if household is None or household.invite_expires_at is None or household.invite_expires_at <= now:
        join_fail_limiter.allow(user_rl, 5, 900.0, record=True)
        join_fail_limiter.allow(ip_rl, 10, 900.0, record=True)
        raise V2ApiError(400, "INVITE_INVALID", "Mã mời không hợp lệ hoặc đã hết hạn.")
    household.invite_code_hash = None
    household.invite_expires_at = None
    existing = db.scalar(
        select(HouseholdMember).where(HouseholdMember.household_id == household.id, HouseholdMember.user_id == user.id)
    )
    if existing is None:
        db.add(HouseholdMember(household_id=household.id, user_id=user.id, role="member", relationship_label=body.relationship_label))
    append_audit(db, "HOUSEHOLD_MEMBER_JOINED", actor_user_id=user.id, household_id=household.id)
    db.commit()
    db.refresh(household)
    return household


@router.post("/households/{household_id}/transfer-owner")
def transfer_owner(household_id: int, body: TransferOwner, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    db.scalar(select(Household.id).where(Household.id == household_id).with_for_update())
    current_owner = require_member_or_403(db, household_id, user.id, owner=True, lock=True)
    target = db.scalar(
        select(HouseholdMember)
        .where(HouseholdMember.household_id == household_id, HouseholdMember.user_id == body.user_id)
        .with_for_update()
    )
    if target is None:
        raise V2ApiError(404, "MEMBER_NOT_FOUND", "Không tìm thấy thành viên nhận quyền.")
    if current_owner.user_id == body.user_id:
        return {"status": "transferred", "owner_user_id": body.user_id}
    current_owner.role = "member"
    target.role = "owner"
    append_audit(db, "HOUSEHOLD_OWNER_TRANSFERRED", actor_user_id=user.id, household_id=household_id, metadata={"new_owner_id": body.user_id})
    db.commit()
    return {"status": "transferred", "owner_user_id": body.user_id}


@router.delete("/households/{household_id}/members/{uid}")
def remove_member(household_id: int, uid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    db.scalar(select(Household.id).where(Household.id == household_id).with_for_update())
    caller = require_member_or_403(db, household_id, user.id, owner=(uid != user.id), lock=True)
    target = db.scalar(
        select(HouseholdMember).where(HouseholdMember.household_id == household_id, HouseholdMember.user_id == uid).with_for_update()
    )
    if target is None:
        raise V2ApiError(404, "MEMBER_NOT_FOUND", "Không tìm thấy thành viên trong hộ gia đình.")
    if target.role == "owner":
        owner_count = db.scalar(
            select(func.count(HouseholdMember.id)).where(HouseholdMember.household_id == household_id, HouseholdMember.role == "owner")
        )
        member_count = db.scalar(select(func.count(HouseholdMember.id)).where(HouseholdMember.household_id == household_id))
        if (owner_count or 0) <= 1 and ((member_count or 0) > 1 or caller.user_id == uid):
            raise V2ApiError(409, "SOLE_OWNER_CANNOT_LEAVE", "Chủ hộ duy nhất phải chuyển quyền trước khi rời hộ.")
    db.delete(target)
    append_audit(db, "HOUSEHOLD_MEMBER_REMOVED", actor_user_id=user.id, household_id=household_id, metadata={"removed_user_id": uid})
    db.commit()
    return {"status": "removed"}


@router.get("/households/{household_id}/elders", response_model=list[ElderRead])
def list_elders(household_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_household_access_or_403(db, household_id, user.id, level="read")
    return list(db.scalars(select(ElderProfile).where(ElderProfile.household_id == household_id).order_by(ElderProfile.id)))


@router.post("/households/{household_id}/elders", response_model=ElderRead, status_code=status.HTTP_201_CREATED)
def create_elder(household_id: int, body: ElderCreate, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_household_access_or_403(db, household_id, user.id, level="owner")
    data = body.model_dump()
    if data.get("birth_date") is not None:
        data["birth_year"] = data["birth_date"].year
    elder = ElderProfile(household_id=household_id, **data)
    db.add(elder)
    db.commit()
    db.refresh(elder)
    return elder


def _owned_elder(db: Session, eid: int, user_id: int) -> ElderProfile:
    elder = db.get(ElderProfile, eid)
    if elder is None:
        raise V2ApiError(404, "ELDER_NOT_FOUND", "Không tìm thấy hồ sơ người thân.")
    try:
        require_household_access(db, elder.household_id, user_id, level="read")
    except PermissionError as exc:
        raise V2ApiError(404, "ELDER_NOT_FOUND", "Không tìm thấy hồ sơ người thân.") from exc
    require_household_access_or_403(db, elder.household_id, user_id, level="owner", lock=True)
    return elder


@router.patch("/elders/{eid}", response_model=ElderRead)
def patch_elder(eid: int, body: ElderPatch, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    elder = _owned_elder(db, eid, user.id)
    updates = body.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(elder, field, value)
    if "birth_date" in updates:
        elder.birth_year = updates["birth_date"].year if updates["birth_date"] is not None else None
    elder.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(elder)
    return elder


@router.delete("/elders/{eid}")
def delete_elder(eid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    elder = _owned_elder(db, eid, user.id)
    db.delete(elder)
    db.commit()
    return {"status": "deleted"}
