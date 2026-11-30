"""Care schedules, Hub HTTP check-ins, and Web Push VAPID subscriptions."""
from __future__ import annotations

import ipaddress
from datetime import datetime, timezone
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, status
from pydantic import Field, ValidationError, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.crud.v2.care import create_schedule, record_checkin
from app.db.session import get_db
from app.models.push_subscription import PushSubscription
from app.models.user import User
from app.models.v2 import CareSchedule, Household, LumoHub, VoiceMessage
from app.routes.v2._deps import V2ApiError, get_current_v2_user, require_member_or_403, verify_hub_hmac
from app.routes.v2._hub_helpers import serialize_checkin_summary
from app.schemas.v2 import Contract
from app.schemas.v2.care import ScheduleCreate, ScheduleRead
from app.schemas.v2.incident import CheckinEvent
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(tags=["v2-care"])


class SchedulePatch(Contract):
    title: str | None = Field(None, min_length=1, max_length=150)
    time_of_day: str | None = Field(None, pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    days_mask: int | None = Field(None, ge=1, le=127)
    voice_message_id: int | None = Field(None, gt=0)
    tts_text: str | None = Field(None, max_length=300)
    is_enabled: bool | None = None


class WebPushKeys(Contract):
    p256dh: str = Field(min_length=1, max_length=256)
    auth: str = Field(min_length=1, max_length=128)


class WebPushCreate(Contract):
    endpoint: str = Field(min_length=1, max_length=512)
    keys: WebPushKeys

    @field_validator("endpoint")
    @classmethod
    def _validate_endpoint(cls, value: str) -> str:
        clean = value.strip()
        parsed = urlparse(clean)
        host = (parsed.hostname or "").lower()
        if parsed.scheme != "https" or not host or parsed.username or parsed.password:
            raise ValueError("Web Push endpoint phải dùng HTTPS hợp lệ.")
        if host in {"localhost", "127.0.0.1", "::1"} or host.endswith(".local"):
            raise ValueError("Không chấp nhận endpoint nội bộ.")
        try:
            ip = ipaddress.ip_address(host)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                raise ValueError("Không chấp nhận địa chỉ IP nội bộ.")
        except ValueError as exc:
            if "nội bộ" in str(exc):
                raise
        return clean


class WebPushDelete(Contract):
    endpoint: str = Field(min_length=1, max_length=512)


@router.get("/households/{household_id}/schedules", response_model=list[ScheduleRead])
def list_schedules(household_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_member_or_403(db, household_id, user.id)
    return list(
        db.scalars(
            select(CareSchedule).where(CareSchedule.household_id == household_id).order_by(CareSchedule.time_of_day)
        )
    )


@router.post("/households/{household_id}/schedules", response_model=ScheduleRead, status_code=status.HTTP_201_CREATED)
def post_schedule(
    household_id: int,
    body: ScheduleCreate,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    try:
        schedule = create_schedule(db, household_id, user.id, body)
    except PermissionError as exc:
        raise V2ApiError(403, "HOUSEHOLD_FORBIDDEN", "Bạn không thuộc hộ gia đình này.") from exc
    except LookupError as exc:
        raise V2ApiError(404, "VOICE_NOT_FOUND", "Không tìm thấy lời nhắn được chọn.") from exc
    db.commit()
    db.refresh(schedule)
    return schedule


@router.patch("/schedules/{sid}", response_model=ScheduleRead)
def patch_schedule(
    sid: int,
    body: SchedulePatch,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    schedule = db.get(CareSchedule, sid)
    if schedule is None:
        raise V2ApiError(404, "SCHEDULE_NOT_FOUND", "Không tìm thấy lịch nhắc.")
    require_member_or_403(db, schedule.household_id, user.id)
    updates = body.model_dump(exclude_unset=True)
    if "voice_message_id" in updates and updates["voice_message_id"] is not None:
        vm = db.scalar(
            select(VoiceMessage.id).where(
                VoiceMessage.id == updates["voice_message_id"],
                VoiceMessage.household_id == schedule.household_id,
            )
        )
        if vm is None:
            raise V2ApiError(404, "VOICE_NOT_FOUND", "Không tìm thấy lời nhắn trong hộ gia đình.")
    for field, value in updates.items():
        setattr(schedule, field, value)
    db.commit()
    db.refresh(schedule)
    return schedule


@router.delete("/schedules/{sid}")
def delete_schedule(sid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    schedule = db.get(CareSchedule, sid)
    if schedule is None:
        raise V2ApiError(404, "SCHEDULE_NOT_FOUND", "Không tìm thấy lịch nhắc.")
    require_member_or_403(db, schedule.household_id, user.id)
    db.delete(schedule)
    db.commit()
    return {"status": "deleted"}


@router.post("/checkins")
async def post_hub_checkin(
    hub_auth: tuple[LumoHub, bytes] = Depends(verify_hub_hmac),
    db: Session = Depends(get_db),
):
    hub, raw_body = hub_auth
    try:
        body = CheckinEvent.model_validate_json(raw_body or b"{}")
    except ValidationError as exc:
        raise V2ApiError(422, "VALIDATION_ERROR", "Dữ liệu check-in không đúng định dạng.") from exc
    if hub.household_id is None:
        raise V2ApiError(403, "HUB_UNCLAIMED", "Thiết bị chưa được gắn vào hộ gia đình.")
    now = datetime.now(timezone.utc)
    if body.occurred_at > 0:
        occurred = datetime.fromtimestamp(body.occurred_at, tz=timezone.utc)
    else:
        from datetime import timedelta

        occurred = now - timedelta(milliseconds=body.uptime_offset_ms)

    checkin = record_checkin(
        db,
        hub.household_id,
        occurred,
        body.source,
        client_event_uuid=body.event_uuid,
    )
    hub.last_checkin_at = occurred
    household = db.get(Household, hub.household_id)
    summary = serialize_checkin_summary(db, household, now) if household is not None else None
    db.commit()
    if summary is not None:
        await ws_manager_v2.broadcast_household(
            hub.household_id,
            {"type": "checkin.recorded", "household_id": hub.household_id, "checkin": summary},
        )
    return {"id": checkin.id, "checkin_date": checkin.checkin_date.isoformat()}


@router.post("/push/web-subscription")
def upsert_web_subscription(
    body: WebPushCreate,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    sub = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    if sub is None:
        sub = PushSubscription(
            user_id=user.id,
            endpoint=body.endpoint,
            p256dh=body.keys.p256dh,
            auth=body.keys.auth,
            is_active=True,
        )
        db.add(sub)
    else:
        sub.user_id = user.id
        sub.p256dh = body.keys.p256dh
        sub.auth = body.keys.auth
        sub.is_active = True
    db.commit()
    return {"status": "subscribed"}


@router.delete("/push/web-subscription")
def delete_web_subscription(
    body: WebPushDelete,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    sub = db.scalar(
        select(PushSubscription).where(
            PushSubscription.endpoint == body.endpoint,
            PushSubscription.user_id == user.id,
        )
    )
    if sub is not None:
        db.delete(sub)
        db.commit()
    return {"status": "deleted"}
