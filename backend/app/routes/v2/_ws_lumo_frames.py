"""Incoming /ws/lumo device frame validation and DB transaction handlers."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import or_, select

from app.crud.v2.care import record_checkin
from app.crud.v2.incident import IncidentConflict, record_incident
from app.crud.v2.session_audit import append_audit
from app.models.v2 import ElderProfile, Household, LumoBand, LumoHub, VoiceMessage
from app.routes.v2._deps import V2ApiError
from app.routes.v2._hub_helpers import (
    apply_hub_telemetry,
    build_band_discovered_event,
    build_sync_config,
    serialize_checkin_summary,
)
from app.schemas.v2.incident import CheckinEvent, SafetyEvent
from app.services.v2.push_payloads import IncidentAlert
from app.services.v2.voice_media import device_voice_metadata
from app.services.v2.ws_manager_v2 import ws_manager_v2

logger = logging.getLogger(__name__)

_HUB_CAPABILITIES = frozenset({
    "audio_16k", "audio_24k", "ble_2slot", "ble_prov_sec1", "ble_bonding",
    "littlefs", "signed_ota", "strict_tls", "lte_4g",
})
_MAX_UPTIME_OFFSET_MS = 31_536_000_000


def _event_occurred_at(occurred_ts: int, uptime_offset_ms: int, now: datetime) -> datetime:
    min_dt = now - timedelta(days=365)
    max_dt = now + timedelta(minutes=10)
    if occurred_ts > 0:
        try:
            candidate = datetime.fromtimestamp(occurred_ts, tz=timezone.utc)
        except (OSError, OverflowError, ValueError):
            candidate = now
    else:
        clamped_ms = max(0, min(_MAX_UPTIME_OFFSET_MS, uptime_offset_ms))
        candidate = now - timedelta(milliseconds=clamped_ms)
    if candidate < min_dt:
        return min_dt
    if candidate > max_dt:
        return max_dt
    return candidate


def _handle_hello_frame(
    db, hub: LumoHub, household_id: int | None, frame: dict, now: datetime, alerts_out
) -> tuple[list[tuple[int, dict, bool]], list[tuple[dict, bool]]]:
    fw = frame.get("fw")
    if isinstance(fw, str):
        hub.firmware_version = fw[:64]
    advertised = frame.get("capabilities")
    changed = False
    if isinstance(advertised, list):
        capabilities = sorted({cap for cap in advertised if isinstance(cap, str) and cap in _HUB_CAPABILITIES})
        changed = hub.capabilities != capabilities
        if changed:
            hub.capabilities = capabilities
    hub.last_heartbeat_at = now
    sync_msg = build_sync_config(db, hub)
    db.commit()
    hub_msgs: list[tuple[dict, bool]] = [(sync_msg, not changed)]
    if changed:
        hub_msgs.append(({"type": "sync_voices"}, False))
    return [], hub_msgs


def _handle_heartbeat_frame(
    db, hub: LumoHub, household_id: int | None, frame: dict, now: datetime, alerts_out
) -> tuple[list[tuple[int, dict, bool]], list[tuple[dict, bool]]]:
    ev = apply_hub_telemetry(db, hub, frame, now, created_incidents=alerts_out)
    db.commit()
    if ev is not None and household_id is not None:
        return [(household_id, ev, False)], []
    return [], []


def _handle_checkin_frame(
    db, hub: LumoHub, household_id: int | None, frame: dict, now: datetime, alerts_out
) -> tuple[list[tuple[int, dict, bool]], list[tuple[dict, bool]]]:
    if hub.household_id is None:
        return [], []
    ev = CheckinEvent.model_validate(frame)
    occurred = _event_occurred_at(ev.occurred_at, ev.uptime_offset_ms, now)
    record_checkin(db, hub.household_id, occurred, ev.source, client_event_uuid=ev.event_uuid)
    hub.last_checkin_at = occurred
    household = db.get(Household, hub.household_id)
    summary = serialize_checkin_summary(db, household, now) if household is not None else None
    db.commit()
    if summary is not None and household_id is not None:
        return [(household_id, {"type": "checkin.recorded", "household_id": household_id, "checkin": summary}, False)], []
    return [], []


def _handle_safety_frame(
    db, hub: LumoHub, household_id: int | None, frame: dict, now: datetime, alerts_out
) -> tuple[list[tuple[int, dict, bool]], list[tuple[dict, bool]]]:
    if hub.household_id is None:
        return [], []
    ev = SafetyEvent.model_validate(frame)
    occurred = _event_occurred_at(ev.occurred_at, ev.uptime_offset_ms, now)
    band = None
    if ev.band_slot is not None:
        band = db.scalar(
            select(LumoBand)
            .outerjoin(ElderProfile, ElderProfile.id == LumoBand.elder_profile_id)
            .where(
                LumoBand.hub_id == hub.id,
                LumoBand.slot_index == ev.band_slot,
                or_(LumoBand.elder_profile_id.is_(None), ElderProfile.household_id == hub.household_id),
            )
        )
    severity = "warning" if ev.event == "soft_fall" else "critical"
    try:
        inc, created = record_incident(
            db, hub.household_id, incident_type=ev.event, severity=severity,
            client_event_uuid=ev.event_uuid, occurred_at=occurred, hub_id=hub.id,
            band_id=band.id if band else None, elder_profile_id=band.elder_profile_id if band else None,
            ai_class=ev.ai_class, ai_confidence_pct=ev.ai_confidence_pct,
        )
    except IncidentConflict:
        logger.warning("Safety event UUID conflict for hub %s household %s: %s", hub.id, hub.household_id, ev.event_uuid)
        return [], []
    except LookupError as exc:
        if exc.args not in (("BAND_NOT_FOUND",), ("ELDER_NOT_FOUND",)):
            raise
        inc, created = record_incident(
            db, hub.household_id, incident_type=ev.event, severity=severity,
            client_event_uuid=ev.event_uuid, occurred_at=occurred, hub_id=hub.id,
            ai_class=ev.ai_class, ai_confidence_pct=ev.ai_confidence_pct,
        )
    alert = IncidentAlert.from_incident(db, inc) if (created and inc.status == "open") else None
    db.commit()
    if created and household_id is not None:
        if alert is not None and alerts_out is not None:
            alerts_out.append(alert)
        return [(household_id, {"type": "incident.triggered", "household_id": household_id, "incident_id": inc.id, "status": inc.status}, False)], []
    return [], []


def _handle_band_discovered_frame(
    db, hub: LumoHub, household_id: int | None, frame: dict, now: datetime, alerts_out
) -> tuple[list[tuple[int, dict, bool]], list[tuple[dict, bool]]]:
    ev = build_band_discovered_event(hub.id, hub.household_id, frame)
    if ev is not None and hub.household_id is not None:
        return [(hub.household_id, ev, True)], []
    return [], []


def _handle_local_ack_frame(
    db, hub: LumoHub, household_id: int | None, frame: dict, now: datetime, alerts_out
) -> tuple[list[tuple[int, dict, bool]], list[tuple[dict, bool]]]:
    if hub.household_id is not None:
        append_audit(db, "HUB_LOCAL_ALARM_MUTED", household_id=hub.household_id, hub_id=hub.id)
        db.commit()
    return [], []


_FRAME_HANDLERS = {
    "hello": _handle_hello_frame,
    "heartbeat": _handle_heartbeat_frame,
    "checkin_event": _handle_checkin_frame,
    "safety_event": _handle_safety_frame,
    "band_discovered": _handle_band_discovered_frame,
    "local_ack": _handle_local_ack_frame,
}


def _process_sync_frame(
    hub_id: int,
    frame: dict,
    *,
    now: datetime,
    alerts_out: list[IncidentAlert] | None,
    session_factory,
) -> tuple[list[tuple[int, dict, bool]], list[tuple[dict, bool]]]:
    ftype = frame.get("type")
    handler = _FRAME_HANDLERS.get(ftype) if isinstance(ftype, str) else None
    if handler is None:
        return [], []
    with session_factory() as db:
        hub = db.get(LumoHub, hub_id, with_for_update=True)
        if hub is None:
            return [], []
        return handler(db, hub, hub.household_id, frame, now, alerts_out)


def _finalize_voice_sync_ack(hub_id: int, vid: int, sha: str, now: datetime, session_factory) -> list[tuple[int, dict, bool]]:
    with session_factory() as db:
        hub = db.get(LumoHub, hub_id)
        msg = db.get(VoiceMessage, vid, with_for_update=True)
        if hub is None or msg is None or hub.household_id is None or msg.household_id != hub.household_id:
            return []
        try:
            metadata = device_voice_metadata(hub, msg)
        except (OSError, V2ApiError):
            return []
        if metadata["sha256"] != sha:
            return []
        msg.synced_to_hub_at = now
        household_id = hub.household_id
        db.commit()
        return [(household_id, {"type": "voice.synced", "household_id": household_id, "voice_message_id": vid}, False)]


async def handle_lumo_frame(
    hub_id: int,
    frame: dict,
    alerts_out: list[IncidentAlert] | None = None,
    *,
    session_factory=None,
) -> list[tuple[int, dict, bool]]:
    ftype = frame.get("type")
    if ftype == "ping":
        await ws_manager_v2.send_to_hub(hub_id, {"type": "pong"})
        return []
    if session_factory is None:
        from app.db.session import SessionLocal

        session_factory = SessionLocal
    now = datetime.now(timezone.utc)
    if ftype == "voice_sync_ack":
        vid = frame.get("voice_message_id")
        sha = frame.get("sha256")
        if type(vid) is int and frame.get("status", "synced") == "synced" and isinstance(sha, str) and len(sha) == 64:
            return await asyncio.to_thread(_finalize_voice_sync_ack, hub_id, vid, sha, now, session_factory)
        return []
    broadcasts, hub_msgs = await asyncio.to_thread(
        _process_sync_frame, hub_id, frame, now=now, alerts_out=alerts_out, session_factory=session_factory
    )
    for msg, dedupe in hub_msgs:
        await ws_manager_v2.send_to_hub(hub_id, msg, dedupe=dedupe)
    return broadcasts
