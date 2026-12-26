"""Care schedules, Hub HTTP check-ins, and Web Push VAPID subscriptions."""
from __future__ import annotations

import asyncio
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, Request, status
from pydantic import Field, ValidationError, field_validator
from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.crud.push_subscription import prune_user_subscriptions
from app.crud.v2.care import create_schedule, record_checkin
from app.crud.v2.household import require_household_access
from app.db.session import get_db
from app.models.push_subscription import PushSubscription
from app.models.user import User
from app.models.v2 import CareSchedule, Household, LumoHub, VoiceMessage
from app.routes.v2._deps import V2ApiError, get_current_v2_user, push_reg_limiter, require_household_access_or_403, verify_hub_hmac
from app.routes.v2._hub_helpers import serialize_checkin_summary
from app.routes.v2._ws_lumo_frames import _event_occurred_at
from app.schemas.v2 import Contract
from app.schemas.v2.care import ScheduleCreate, ScheduleRead
from app.schemas.v2.incident import CheckinEvent
from app.services.v2.web_push import web_push_endpoint_host
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(tags=["v2-care"])


class SchedulePatch(Contract):
    title: str | None = Field(None, min_length=1, max_length=150)
    time_of_day: str | None = Field(None, pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    days_mask: int | None = Field(None, ge=1, le=127)
    scheduled_date: date | None = None
    completed_date: date | None = None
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
        if web_push_endpoint_host(clean) is None:
            raise ValueError("Dịch vụ thông báo của trình duyệt chưa được hỗ trợ.")
        return clean


class WebPushDelete(Contract):
    endpoint: str = Field(min_length=1, max_length=512)


@router.get("/households/{household_id}/schedules", response_model=list[ScheduleRead])
def list_schedules(household_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_household_access_or_403(db, household_id, user.id, level="read")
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
    try:
        require_household_access(db, schedule.household_id, user.id, level="read")
    except PermissionError as exc:
        raise V2ApiError(404, "SCHEDULE_NOT_FOUND", "Không tìm thấy lịch nhắc.") from exc
    require_household_access_or_403(db, schedule.household_id, user.id, level="care")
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
    try:
        require_household_access(db, schedule.household_id, user.id, level="read")
    except PermissionError as exc:
        raise V2ApiError(404, "SCHEDULE_NOT_FOUND", "Không tìm thấy lịch nhắc.") from exc
    require_household_access_or_403(db, schedule.household_id, user.id, level="care")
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
    occurred = _event_occurred_at(body.occurred_at, body.uptime_offset_ms, now)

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
    request: Request,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    if not push_reg_limiter.allow(f"web_push:{user.id}", 20, 60.0):
        raise V2ApiError(429, "RATE_LIMITED", "Thao tác đăng ký thông báo quá nhanh, vui lòng đợi một lát.")
    sid = getattr(request.state, "session_family_id", None)
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    prune_user_subscriptions(db, user_id=user.id, exclude_endpoint=body.endpoint, keep_limit=9)
    values = dict(
        user_id=user.id,
        p256dh=body.keys.p256dh,
        auth=body.keys.auth,
        session_family_id=sid,
        is_active=True,
        last_used_at=datetime.now(timezone.utc),
    )
    statement = insert(PushSubscription).values(endpoint=body.endpoint, **values)
    subscription_id = db.scalar(
        statement.on_conflict_do_update(
            index_elements=[PushSubscription.endpoint],
            set_=values,
            where=or_(PushSubscription.user_id == user.id, PushSubscription.is_active.is_(False)),
        ).returning(PushSubscription.id)
    )
    if subscription_id is None:
        raise V2ApiError(409, "PUSH_SUBSCRIPTION_CONFLICT", "Hãy tắt thông báo cũ trên trình duyệt rồi đăng ký lại.")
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
