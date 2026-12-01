"""Serialized telemetry, band state, quiet-hours, and check-in summary helpers for v2 Hub routes."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from pydantic import ValidationError
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.v2 import DailyCheckin, ElderProfile, Household, LumoBand, LumoHub
from app.routes.v2._deps import V2ApiError
from app.schemas.v2.device import OFFLINE_THRESHOLD_SECONDS
from app.schemas.v2.incident import BandDiscoveredEvent


def household_bands(db: Session, hub: LumoHub) -> list[tuple[LumoBand, ElderProfile | None]]:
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
        "capabilities": list(hub.capabilities or []),
    }


def serialize_bands(db: Session, hub: LumoHub, now: datetime | None = None) -> list[dict]:
    household = db.get(Household, hub.household_id) if hub.household_id is not None else None
    if household is None:
        return []
    today = (now or datetime.now(timezone.utc)).astimezone(ZoneInfo(household.timezone)).date()
    result = []
    for b, ep in household_bands(db, hub):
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
