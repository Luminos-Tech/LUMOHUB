"""Shared Hub configuration, telemetry, quiet-hours, and serialization helpers for v2."""
from __future__ import annotations

from datetime import date, datetime, time as dt_time, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from pydantic import ValidationError
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.crud.v2.incident import record_incident
from app.models.v2 import (
    DailyCheckin,
    ElderProfile,
    Household,
    LumoBand,
    LumoHub,
    SafetyIncident,
)
from app.routes.v2._deps import V2ApiError
from app.schemas.v2.device import OFFLINE_THRESHOLD_SECONDS
from app.schemas.v2.incident import BandDiscoveredEvent
from app.services.v2.ai_memory import ai_memory
from app.services.v2.push_service import IncidentAlert
from app.services.v2.ws_manager_v2 import ws_manager_v2


def is_quiet_hours_active(household: Household, now: datetime | None = None) -> bool:
    if not household.quiet_hours_enabled:
        return False
    ref = now or datetime.now(timezone.utc)
    local_t = ref.astimezone(ZoneInfo(household.timezone)).time()
    sh, sm = map(int, household.quiet_start_time.split(":"))
    eh, em = map(int, household.quiet_end_time.split(":"))
    start = dt_time(sh, sm)
    end = dt_time(eh, em)
    if start <= end:
        return start <= local_t < end
    return local_t >= start or local_t < end


def _household_bands(db: Session, hub: LumoHub) -> list[tuple[LumoBand, ElderProfile | None]]:
    if hub.household_id is None:
        return []
    rows = db.execute(
        select(LumoBand, ElderProfile)
        .outerjoin(ElderProfile, ElderProfile.id == LumoBand.elder_profile_id)
        .where(
            LumoBand.hub_id == hub.id,
            or_(LumoBand.elder_profile_id.is_(None), ElderProfile.household_id == hub.household_id),
        )
        .order_by(LumoBand.slot_index)
    )
    return [(band, elder) for band, elder in rows]


def clear_hub_household_data(db: Session, hub: LumoHub) -> None:
    db.execute(delete(LumoBand).where(LumoBand.hub_id == hub.id))
    hub.last_checkin_at = None
    hub.power_lost_since = None


async def sync_hub_released(hub_id: int, old_household_id: int, config: dict) -> None:
    ai_memory.clear_hub(old_household_id, hub_id)
    ws_manager_v2.update_hub_household(hub_id, None)
    await ws_manager_v2.send_to_hub(hub_id, config)
    await ws_manager_v2.send_to_hub(hub_id, {"type": "sync_voices"})


def build_sync_config(db: Session, hub: LumoHub, household: Household | None = None) -> dict:
    if household is None and hub.household_id is not None:
        household = db.get(Household, hub.household_id)
    return {
        "type": "sync_config",
        "speaker_volume": hub.speaker_volume,
        "led_brightness": hub.led_brightness,
        "grace_period_sec": hub.grace_period_sec,
        "quiet_hours": {
            "enabled": bool(household.quiet_hours_enabled) if household else True,
            "start": household.quiet_start_time if household else "21:30",
            "end": household.quiet_end_time if household else "06:00",
        },
        "band_whitelist": [
            {"slot": b.slot_index, "mac": b.ble_mac, "wear_mode": b.wear_mode}
            for b, _ in _household_bands(db, hub)
        ],
    }


def serialize_hub(hub: LumoHub, now: datetime | None = None) -> dict:
    ref = now or datetime.now(timezone.utc)
    is_online = bool(hub.is_online)
    if is_online and hub.last_heartbeat_at is not None:
        if (ref - hub.last_heartbeat_at).total_seconds() > OFFLINE_THRESHOLD_SECONDS:
            is_online = False
    return {
        "id": hub.id,
        "serial_code": hub.serial_code,
        "is_online": is_online,
        "connection_type": hub.connection_type,
        "is_charging_ac": bool(hub.is_charging_ac),
        "battery_pct": hub.battery_pct,
        "mic_muted_hw": bool(hub.mic_muted_hw),
        "last_heartbeat_at": hub.last_heartbeat_at.isoformat() if hub.last_heartbeat_at else None,
        "speaker_volume": hub.speaker_volume,
        "led_brightness": hub.led_brightness,
        "grace_period_sec": hub.grace_period_sec,
        "rssi_dbm": hub.rssi_dbm,
        "firmware_version": hub.firmware_version,
    }


def serialize_bands(db: Session, hub: LumoHub, now: datetime | None = None) -> list[dict]:
    household = db.get(Household, hub.household_id) if hub.household_id is not None else None
    if household is None:
        return []
    today = (now or datetime.now(timezone.utc)).astimezone(ZoneInfo(household.timezone)).date()
    result = []
    for b, ep in _household_bands(db, hub):
        safety_status = "normal"
        if b.battery_pct is not None and b.battery_pct < 20:
            safety_status = "battery_low"
        elif not b.is_ble_connected:
            safety_status = "disconnected"
        result.append(
            {
                "id": b.id,
                "slot_index": b.slot_index,
                "elder_profile_id": b.elder_profile_id,
                "elder_name": ep.display_name if ep else f"Band {b.slot_index}",
                "elder_phone": ep.phone if ep else None,
                "ble_mac": b.ble_mac,
                "wear_mode": b.wear_mode,
                "is_ble_connected": bool(b.is_ble_connected),
                "battery_pct": b.battery_pct,
                "steps_today": b.steps_today if b.activity_date == today else 0,
                "activity_minutes_today": b.activity_minutes_today if b.activity_date == today else 0,
                "safety_status": safety_status,
            }
        )
    return result


def resolve_band_elder_id(
    db: Session, household_id: int, elder_profile_id: int, *, exclude_band_id: int | None = None
) -> int:
    ep = db.get(ElderProfile, elder_profile_id)
    if ep is None or ep.household_id != household_id:
        raise V2ApiError(404, "ELDER_NOT_FOUND", "Không tìm thấy hồ sơ người thân trong hộ.")
    stmt = select(LumoBand.id).where(LumoBand.elder_profile_id == ep.id)
    if exclude_band_id is not None:
        stmt = stmt.where(LumoBand.id != exclude_band_id)
    if db.scalar(stmt) is not None:
        raise V2ApiError(409, "ELDER_ALREADY_ASSIGNED", "Hồ sơ người thân này đã được gán cho một vòng đeo khác.")
    return ep.id


def build_telemetry_snapshot(db: Session, hub: LumoHub, now: datetime | None = None) -> dict | None:
    if hub.household_id is None:
        return None
    ref = now or datetime.now(timezone.utc)
    return {
        "type": "telemetry.updated",
        "household_id": hub.household_id,
        "hub": serialize_hub(hub, ref),
        "bands": serialize_bands(db, hub, ref),
    }


def serialize_checkin_summary(db: Session, household: Household, now: datetime | None = None) -> dict | None:
    ref = now or datetime.now(timezone.utc)
    tz = ZoneInfo(household.timezone)
    today_local = ref.astimezone(tz).date()
    week_start = today_local - timedelta(days=6)
    rows = list(
        db.scalars(
            select(DailyCheckin).where(
                DailyCheckin.household_id == household.id,
                DailyCheckin.checkin_date >= week_start,
                DailyCheckin.checkin_date <= today_local,
            )
        )
    )
    by_date = {r.checkin_date: r for r in rows}
    today_row = by_date.get(today_local)
    week_dots = [
        {
            "date": (week_start + timedelta(days=offset)).isoformat(),
            "checked_in": (week_start + timedelta(days=offset)) in by_date,
        }
        for offset in range(7)
    ]
    if today_row is None:
        return None
    return {
        "date": today_row.checkin_date.isoformat(),
        "first_checkin_at": today_row.first_checkin_at.astimezone(tz).isoformat(),
        "source": today_row.checkin_source,
        "week_dots": week_dots,
    }


def _resolve_active_system_incident(db: Session, household_id: int, incident_type: str, now: datetime) -> None:
    active = list(
        db.scalars(
            select(SafetyIncident).where(
                SafetyIncident.household_id == household_id,
                SafetyIncident.incident_type == incident_type,
                SafetyIncident.status.in_(("open", "checking")),
            ).with_for_update()
        )
    )
    for inc in active:
        inc.status = "resolved"
        inc.resolved_at = now
        inc.resolution_note = "Tự động khôi phục từ tín hiệu thiết bị."


def _opt_int(value: Any) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError("Boolean is not valid integer telemetry")
    return int(value)


def _update_band_activity(band: LumoBand, today: date, item: dict) -> None:
    same_day = band.activity_date == today
    if not same_day:
        band.activity_date = today
        band.steps_today = 0
        band.activity_minutes_today = 0

    if (steps := _opt_int(item.get("steps"))) is not None:
        steps = max(0, min(65535, steps))
        if same_day:
            delta = steps - band.last_raw_steps if steps >= band.last_raw_steps else steps
            band.steps_today += delta
        band.last_raw_steps = steps

    if (minutes := _opt_int(item.get("activity_min"))) is not None:
        minutes = max(0, min(65535, minutes))
        previous = band.last_raw_activity_minutes
        if same_day and previous is not None:
            delta = minutes - previous if minutes >= previous else minutes
            band.activity_minutes_today = min(1440, band.activity_minutes_today + delta)
        band.last_raw_activity_minutes = minutes


def apply_hub_telemetry(
    db: Session,
    hub: LumoHub,
    payload: dict,
    now: datetime,
    *,
    created_incidents: list[IncidentAlert] | None = None,
) -> dict | None:
    """Update hub & paired band state from heartbeat/telemetry; returns broadcast event or None."""
    hub.is_online = True
    hub.last_heartbeat_at = now
    conn_type = payload.get("connection_type")
    if conn_type in ("wifi", "lte_4g"):
        hub.connection_type = conn_type
    if (rssi := _opt_int(payload.get("rssi_dbm"))) is not None:
        hub.rssi_dbm = rssi
    if (batt := _opt_int(payload.get("battery_pct"))) is not None:
        hub.battery_pct = max(0, min(100, batt))
    if payload.get("mic_muted_hw") is not None:
        hub.mic_muted_hw = bool(payload["mic_muted_hw"])
    if payload.get("is_charging_ac") is not None:
        charging = bool(payload["is_charging_ac"])
        if not charging and hub.is_charging_ac:
            hub.power_lost_since = now
        elif charging:
            hub.power_lost_since = None
            if hub.household_id is not None:
                _resolve_active_system_incident(db, hub.household_id, "hub_power_lost", now)
        hub.is_charging_ac = charging
        if (
            not charging
            and hub.household_id is not None
            and hub.power_lost_since is not None
            and (now - hub.power_lost_since).total_seconds() >= 30
        ):
            inc, created = record_incident(
                db,
                hub.household_id,
                incident_type="hub_power_lost",
                severity="warning",
                hub_id=hub.id,
                occurred_at=now,
            )
            if created and inc.status == "open" and created_incidents is not None:
                created_incidents.append(IncidentAlert.from_incident(db, inc))

    if hub.household_id is not None:
        _resolve_active_system_incident(db, hub.household_id, "hub_offline", now)

    bands_payload = payload.get("bands") or []
    if bands_payload and isinstance(bands_payload, list) and hub.household_id is not None:
        household = db.get(Household, hub.household_id)
        today = now.astimezone(ZoneInfo(household.timezone)).date()
        existing = {
            b.slot_index: b
            for b in db.scalars(select(LumoBand).where(LumoBand.hub_id == hub.id).with_for_update())
        }
        for item in bands_payload:
            if not isinstance(item, dict):
                continue
            slot = item.get("slot")
            band = existing.get(slot)
            if band is None:
                continue
            if item.get("connected") is not None:
                band.is_ble_connected = bool(item["connected"])
            if (bbatt := _opt_int(item.get("battery_pct"))) is not None:
                band.battery_pct = max(0, min(100, bbatt))
            _update_band_activity(band, today, item)
            band.last_seen_at = now
    db.flush()
    return build_telemetry_snapshot(db, hub, now)


def build_band_discovered_event(hub_id: int, household_id: int | None, frame: dict) -> dict | None:
    if household_id is None:
        return None
    try:
        ev = BandDiscoveredEvent.model_validate(frame)
    except ValidationError:
        return None
    mac = ev.ble_mac.upper()
    name = (ev.device_name or "LUMO Band v2").strip() or "LUMO Band v2"
    return {
        "type": "band.discovered",
        "household_id": household_id,
        "hub_id": hub_id,
        "ble_mac": mac,
        "suggested_slot": ev.suggested_slot,
        "rssi_dbm": ev.rssi_dbm,
        "device_name": name,
        "qr_payload": f"LUMOBAND:{mac}",
    }
