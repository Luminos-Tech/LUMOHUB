"""Schedule household reminders and generate alerts from current Hub telemetry."""
from __future__ import annotations

import asyncio
import calendar
import logging
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, or_, select

from app.crud.v2.care import claim_schedule_minute
from app.crud.v2.incident import record_incident
from app.db.session import SessionLocal
from app.models.v2 import CareSchedule, DailyCheckin, ElderProfile, Household, LumoBand, LumoHub, SafetyIncident, SecurityAuditLog, UserSessionV2, VoiceMessage
from app.routes.v2._hub_helpers import build_telemetry_snapshot, is_quiet_hours_active
from app.schemas.v2.device import OFFLINE_THRESHOLD_SECONDS
from app.services.tts_service import SAMPLE_RATE_HZ, synthesize_pcm
from app.services.v2.push_payloads import IncidentAlert
from app.services.v2.push_service import mobile_push_service
from app.services.v2.voice_media import VALID_SLOTS, pcm_24k_for_stream
from app.services.v2.web_push import notify_incident_channels, send_household_info_web_push
from app.services.v2.tts_jobs import hub_tts_scope
from app.services.v2.ws_manager_v2 import v2_tts_jobs, ws_manager_v2

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class DueReminder:
    hub_id: int
    household_id: int
    claimed_at: datetime | None
    volume: int
    slot_key: str | None
    voice_message_id: int | None
    tts_text: str | None


def collect_due_reminders(now: datetime) -> list[DueReminder]:
    reminders = []
    cutoff = now - timedelta(seconds=OFFLINE_THRESHOLD_SECONDS)
    with SessionLocal.begin() as db:
        rows = db.execute(
            select(CareSchedule, Household, LumoHub)
            .join(Household, Household.id == CareSchedule.household_id)
            .join(LumoHub, LumoHub.household_id == Household.id)
            .where(CareSchedule.is_enabled.is_(True), LumoHub.is_online.is_(True), LumoHub.last_heartbeat_at >= cutoff)
            .order_by(LumoHub.id, CareSchedule.id)
        )
        for schedule, household, hub in rows:
            local_now = now.astimezone(ZoneInfo(household.timezone))
            local_date = local_now.date()
            if schedule.time_of_day != local_now.strftime("%H:%M"):
                continue
            if schedule.scheduled_date is not None:
                if schedule.scheduled_date != local_date:
                    continue
            elif not schedule.days_mask & (1 << local_now.weekday()):
                continue
            if is_quiet_hours_active(household, now):
                continue
            voice = db.get(VoiceMessage, schedule.voice_message_id) if schedule.voice_message_id else None
            slot = voice.slot_key if voice and voice.household_id == household.id else None
            vid = voice.id if slot is not None else None
            tts_text = schedule.tts_text or schedule.title
            if claim_schedule_minute(db, household.id, schedule.id, now) is not None:
                reminders.append(DueReminder(hub.id, household.id, hub.claimed_at, hub.speaker_volume, slot, vid, tts_text))
    return reminders


def _still_assigned(reminder: DueReminder) -> bool:
    with SessionLocal() as db:
        hub = db.get(LumoHub, reminder.hub_id)
        return hub is not None and hub.household_id == reminder.household_id and hub.claimed_at == reminder.claimed_at


def _load_custom_voice_pcm(household_id: int, voice_message_id: int) -> bytes | None:
    with SessionLocal() as db:
        msg = db.get(VoiceMessage, voice_message_id)
        if msg is None or msg.household_id != household_id:
            return None
        return pcm_24k_for_stream(msg)


async def _dispatch_single_reminder(reminder: DueReminder, sem: asyncio.Semaphore) -> None:
    async with sem:
        try:
            if reminder.slot_key is not None and reminder.slot_key in VALID_SLOTS:
                payload = {"type": "play_voice_slot", "slot_key": reminder.slot_key, "volume": reminder.volume}
            else:
                pcm = None
                if reminder.voice_message_id is not None:
                    pcm = await asyncio.to_thread(_load_custom_voice_pcm, reminder.household_id, reminder.voice_message_id)
                if pcm is None:
                    pcm = await asyncio.to_thread(synthesize_pcm, reminder.tts_text, "Kore")
                job_id = await asyncio.to_thread(
                    v2_tts_jobs.put,
                    hub_tts_scope(reminder.hub_id, reminder.claimed_at),
                    pcm,
                )
                if not job_id:
                    return
                payload = {
                    "type": "speak", "job_id": job_id, "audio_path": f"/api/v2/device/tts/{job_id}",
                    "sample_rate": SAMPLE_RATE_HZ, "volume": reminder.volume,
                }
            if await asyncio.to_thread(_still_assigned, reminder):
                await ws_manager_v2.send_to_hub(reminder.hub_id, payload)
        except Exception:
            logger.exception("Failed dispatching reminder for household %s hub %s", reminder.household_id, reminder.hub_id)


async def dispatch_care_schedules() -> None:
    reminders = await asyncio.to_thread(collect_due_reminders, datetime.now(timezone.utc))
    if not reminders:
        return
    sem = asyncio.Semaphore(5)
    await asyncio.gather(*(_dispatch_single_reminder(r, sem) for r in reminders))


def _add_alert(db, alerts: list[IncidentAlert], hub: LumoHub, now: datetime, kind: str, *, band=None) -> None:
    incident, created = record_incident(
        db, hub.household_id, incident_type=kind, severity="warning", occurred_at=now,
        hub_id=hub.id, band_id=band.id if band is not None else None,
    )
    if created:
        alerts.append(IncidentAlert.from_incident(db, incident))


def collect_device_alerts(now: datetime) -> tuple[list[IncidentAlert], list[dict]]:
    cutoff = now - timedelta(seconds=OFFLINE_THRESHOLD_SECONDS)
    alerts, telemetry = [], []
    with SessionLocal.begin() as db:
        for hub in db.scalars(select(LumoHub).where(
            LumoHub.household_id.is_not(None), LumoHub.last_heartbeat_at < cutoff,
            or_(LumoHub.claimed_at.is_(None), LumoHub.claimed_at < cutoff),
        ).with_for_update()):
            # A prior incident for the same outage remains acknowledged until a new heartbeat.
            reported = db.scalar(select(SafetyIncident.id).where(
                SafetyIncident.household_id == hub.household_id,
                SafetyIncident.hub_id == hub.id,
                SafetyIncident.incident_type == "hub_offline",
                SafetyIncident.occurred_at >= func.greatest(hub.last_heartbeat_at, hub.claimed_at),
            ).limit(1))
            if hub.is_online:
                hub.is_online = False
                snapshot = build_telemetry_snapshot(db, hub, now)
                if snapshot is not None:
                    telemetry.append(snapshot)
            if reported is None:
                _add_alert(db, alerts, hub, now, "hub_offline")

        low_bands = db.execute(
            select(LumoHub, LumoBand)
            .join(LumoBand, LumoBand.hub_id == LumoHub.id)
            .outerjoin(ElderProfile, ElderProfile.id == LumoBand.elder_profile_id)
            .where(
                LumoHub.household_id.is_not(None), LumoBand.battery_pct.is_not(None),
                or_(LumoBand.elder_profile_id.is_(None), ElderProfile.household_id == LumoHub.household_id),
                or_(
                    (LumoBand.battery_pct < 20) & LumoBand.battery_low_alerted.is_(False),
                    (LumoBand.battery_pct >= 25) & LumoBand.battery_low_alerted.is_(True),
                ),
            ).order_by(LumoHub.id, LumoBand.id).with_for_update(of=(LumoHub, LumoBand))
        )
        for hub, band in low_bands:
            band.battery_low_alerted = band.battery_pct < 20
            if band.battery_low_alerted:
                _add_alert(db, alerts, hub, now, "band_battery_low", band=band)
    return alerts, telemetry


def collect_silence_alerts(now: datetime) -> list[IncidentAlert]:
    alerts = []
    with SessionLocal.begin() as db:
        for hub, household in db.execute(
            select(LumoHub, Household).join(Household, Household.id == LumoHub.household_id)
            .where(LumoHub.is_online.is_(True), LumoHub.last_heartbeat_at >= now - timedelta(seconds=OFFLINE_THRESHOLD_SECONDS))
            .order_by(LumoHub.id).with_for_update(of=LumoHub)
        ):
            if is_quiet_hours_active(household, now):
                continue
            cutoff = now - timedelta(hours=household.silence_threshold_hours)
            last_checkin = db.scalar(select(func.max(DailyCheckin.last_checkin_at)).where(DailyCheckin.household_id == household.id))
            baseline = max(timestamp for timestamp in (household.created_at, hub.claimed_at, last_checkin) if timestamp is not None)
            if baseline >= cutoff:
                continue
            recently_notified = db.scalar(select(SafetyIncident.id).where(
                SafetyIncident.household_id == household.id,
                SafetyIncident.incident_type == "abnormal_silence",
                or_(SafetyIncident.status.in_(("open", "checking")), SafetyIncident.resolved_at >= cutoff),
            ).limit(1))
            if recently_notified is None:
                _add_alert(db, alerts, hub, now, "abnormal_silence")
    return alerts


async def _notify_single_alert(alert: IncidentAlert, sem: asyncio.Semaphore) -> None:
    async with sem:
        try:
            await ws_manager_v2.broadcast_household(alert.household_id, {
                "type": "incident.triggered", "household_id": alert.household_id,
                "incident_id": alert.incident_id, "status": alert.status,
            })
            await notify_incident_channels(SessionLocal, alert)
        except Exception:
            logger.exception("Failed notifying alert %s for household %s", alert.incident_id, alert.household_id)


async def _notify_alerts(alerts: list[IncidentAlert]) -> None:
    if not alerts:
        return
    sem = asyncio.Semaphore(5)
    await asyncio.gather(*(_notify_single_alert(a, sem) for a in alerts))


async def detect_device_alerts() -> None:
    alerts, telemetry = await asyncio.to_thread(collect_device_alerts, datetime.now(timezone.utc))
    for snapshot in telemetry:
        await ws_manager_v2.broadcast_household(snapshot["household_id"], snapshot)
    await _notify_alerts(alerts)


async def detect_abnormal_silence() -> None:
    alerts = await asyncio.to_thread(collect_silence_alerts, datetime.now(timezone.utc))
    await _notify_alerts(alerts)


@dataclass(frozen=True)
class DueBirthday:
    elder_id: int
    household_id: int
    display_name: str
    birth_date_str: str


def collect_due_birthdays(now: datetime) -> list[DueBirthday]:
    due: list[DueBirthday] = []
    with SessionLocal.begin() as db:
        rows = db.execute(
            select(ElderProfile, Household)
            .join(Household, Household.id == ElderProfile.household_id)
            .where(ElderProfile.birth_date.is_not(None))
            .order_by(ElderProfile.id)
            .with_for_update(of=ElderProfile)
        )
        for elder, household in rows:
            if elder.birth_date is None:
                continue
            local_now = now.astimezone(ZoneInfo(household.timezone))
            if local_now.hour < 8 or (elder.last_birthday_notified_year or 0) >= local_now.year:
                continue
            target_month, target_day = elder.birth_date.month, elder.birth_date.day
            if target_month == 2 and target_day == 29 and not calendar.isleap(local_now.year):
                target_day = 28
            if local_now.month != target_month or local_now.day != target_day:
                continue
            elder.last_birthday_notified_year = local_now.year
            due.append(
                DueBirthday(
                    elder_id=elder.id,
                    household_id=household.id,
                    display_name=elder.display_name,
                    birth_date_str=elder.birth_date.strftime("%d/%m/%Y"),
                )
            )
    return due


async def _dispatch_single_birthday(item: DueBirthday, sem: asyncio.Semaphore) -> None:
    async with sem:
        try:
            title = f"Chúc mừng sinh nhật {item.display_name}!"
            body = (
                f"Hôm nay là sinh nhật {item.display_name} ({item.birth_date_str}). "
                "Mở LUMO để gửi lời chúc hoặc gọi điện cho ba mẹ nhé."
            )
            await asyncio.gather(
                send_household_info_web_push(SessionLocal, item.household_id, title, body, url="/lich-nhac"),
                mobile_push_service.notify_household_info(
                    SessionLocal,
                    item.household_id,
                    title,
                    body,
                    data={"type": "elder_birthday", "elder_id": str(item.elder_id)},
                ),
            )
        except Exception:
            logger.exception("Failed dispatching birthday notice for elder %s", item.elder_id)


async def dispatch_elder_birthday_notifications() -> None:
    due = await asyncio.to_thread(collect_due_birthdays, datetime.now(timezone.utc))
    if not due:
        return
    sem = asyncio.Semaphore(5)
    await asyncio.gather(*(_dispatch_single_birthday(item, sem) for item in due))


def _cleanup_expired_v2_sessions() -> None:
    now = datetime.now(timezone.utc)
    nonce_cutoff = now - timedelta(minutes=10)
    with SessionLocal.begin() as db:
        active_families = select(UserSessionV2.family_id).where(UserSessionV2.expires_at > now).distinct()
        retained_roots = (
            select(func.min(UserSessionV2.id))
            .where(UserSessionV2.family_id.in_(active_families))
            .group_by(UserSessionV2.family_id)
        )
        db.execute(
            delete(UserSessionV2).where(
                UserSessionV2.expires_at <= now,
                UserSessionV2.id.notin_(retained_roots),
            )
        )
        db.execute(
            delete(SecurityAuditLog).where(
                SecurityAuditLog.event_code == "hmac_nonce",
                SecurityAuditLog.created_at < nonce_cutoff,
            )
        )


async def cleanup_expired_v2_sessions() -> None:
    await asyncio.to_thread(_cleanup_expired_v2_sessions)
