from zoneinfo import ZoneInfo

from sqlalchemy import func, or_, select, update
from sqlalchemy.dialects.postgresql import insert

from app.models.v2 import CareSchedule, DailyCheckin, Household, VoiceMessage
from .household import require_household_access, require_member
from .session_audit import append_audit
from app.models.v2 import SecurityAuditLog

def record_checkin(db, household_id, occurred_at, source, *, client_event_uuid=None):
    """Record a verified Hub interaction. Caller resolves the authenticated household."""
    if occurred_at.utcoffset() is None:
        raise ValueError("Check-in timestamp must carry an offset")
    query = select(Household.timezone).where(Household.id == household_id)
    if client_event_uuid is not None:
        query = query.with_for_update()
    timezone = db.scalar(query)
    if timezone is None:
        raise LookupError("HOUSEHOLD_NOT_FOUND")
    checkin_date = occurred_at.astimezone(ZoneInfo(timezone)).date()
    if client_event_uuid is not None:
        previous = db.scalar(select(SecurityAuditLog).where(
            SecurityAuditLog.household_id == household_id,
            SecurityAuditLog.event_code == "HUB_CHECKIN_RECORDED",
            SecurityAuditLog.metadata_json["event_uuid"].astext == client_event_uuid,
        ))
        if previous is not None:
            return db.get(DailyCheckin, previous.metadata_json["checkin_id"])
    statement = insert(DailyCheckin).values(
        household_id=household_id,
        checkin_date=checkin_date,
        first_checkin_at=occurred_at,
        last_checkin_at=occurred_at,
        checkin_source=source,
    )
    checkin = db.scalars(statement.on_conflict_do_update(
        index_elements=[DailyCheckin.household_id, DailyCheckin.checkin_date],
        set_={
            "first_checkin_at": func.least(DailyCheckin.first_checkin_at, occurred_at),
            "last_checkin_at": func.greatest(DailyCheckin.last_checkin_at, occurred_at),
            "total_interactions": DailyCheckin.total_interactions + 1,
        },
    ).returning(DailyCheckin), execution_options={"populate_existing": True}).one()
    if client_event_uuid is not None:
        append_audit(db, "HUB_CHECKIN_RECORDED", household_id=household_id,
                     metadata={"event_uuid": client_event_uuid, "checkin_id": checkin.id})
    return checkin

def claim_schedule_minute(db, household_id, schedule_id, scheduled_at):
    if scheduled_at.utcoffset() is None:
        raise ValueError("Schedule timestamp must carry an offset")
    minute = scheduled_at.replace(second=0, microsecond=0)
    return db.scalar(update(CareSchedule).where(
        CareSchedule.household_id == household_id,
        CareSchedule.id == schedule_id,
        CareSchedule.is_enabled.is_(True),
        or_(CareSchedule.last_triggered_at.is_(None), CareSchedule.last_triggered_at < minute),
    ).values(last_triggered_at=minute).returning(CareSchedule))

def list_voice_messages(db, household_id, user_id):
    require_member(db, household_id, user_id)
    return list(db.scalars(select(VoiceMessage).where(
        VoiceMessage.household_id == household_id,
    ).order_by(VoiceMessage.id)))

def create_schedule(db, household_id, user_id, body):
    require_household_access(db, household_id, user_id, level="care")
    if body.voice_message_id is not None and db.scalar(select(VoiceMessage.id).where(
        VoiceMessage.household_id == household_id,
        VoiceMessage.id == body.voice_message_id,
    )) is None:
        raise LookupError("VOICE_NOT_FOUND")
    schedule = CareSchedule(household_id=household_id, **body.model_dump())
    db.add(schedule)
    db.flush()
    return schedule
