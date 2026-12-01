"""WebSocket handlers for /ws/family (ws_ticket) and /ws/lumo (HMAC + legacy fallback)."""
from __future__ import annotations

import asyncio
import json
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError
from sqlalchemy import or_, select

from app.core.config import settings
from app.core.security_v2 import (
    HubAuthError, SecretCryptoError, WsAuthError, WsTicketError, consume_ws_ticket_atomic,
    decrypt_device_secret, parse_hub_headers, receive_ws_auth_ticket, verify_hub_signature,
)
from app.crud.v2.care import record_checkin
from app.crud.v2.incident import IncidentConflict, record_incident
from app.crud.v2.session_audit import append_audit, is_session_family_active
from app.db.session import SessionLocal
from app.models.user import User
from app.models.v2 import ElderProfile, Household, HouseholdMember, LumoBand, LumoHub, VoiceMessage
from app.routes.v2._deps import V2ApiError, get_nonce_store_for_bind, mask_ip
from app.routes.v2._hub_helpers import apply_hub_telemetry, build_band_discovered_event, build_sync_config, build_telemetry_snapshot, serialize_checkin_summary
from app.routes.v2.voice_messages import device_voice_metadata
from app.schemas.v2.incident import CheckinEvent, SafetyEvent
from app.services.v2.push_payloads import IncidentAlert
from app.services.v2.web_push import notify_incident_channels
from app.services.v2.ws_manager_v2 import ws_manager_v2
from app.websocket.routes import lumo_websocket as legacy_lumo_websocket

router = APIRouter()

_HUB_CAPABILITIES = frozenset({
    "audio_16k", "audio_24k", "ble_2slot", "ble_prov_sec1", "ble_bonding",
    "littlefs", "signed_ota", "strict_tls", "lte_4g",
})


def _has_household_role(user_id: int, household_id: int, roles: tuple[str, ...]) -> bool:
    with SessionLocal() as db:
        return db.scalar(select(HouseholdMember.id).join(User, User.id == HouseholdMember.user_id).where(
            HouseholdMember.household_id == household_id, HouseholdMember.user_id == user_id,
            User.is_active.is_(True), HouseholdMember.role.in_(roles),
        )) is not None


def _is_ws_session_active(user_id: int, sid: str) -> bool:
    try:
        fid = UUID(sid)
    except ValueError:
        return False
    with SessionLocal() as db:
        return is_session_family_active(db, user_id=user_id, family_id=fid, now=datetime.now(timezone.utc))


ws_manager_v2.family_authorizer = lambda uid, hh_id: _has_household_role(uid, hh_id, ("owner", "member"))
ws_manager_v2.owner_authorizer = lambda uid, hh_id: _has_household_role(uid, hh_id, ("owner",))
ws_manager_v2.session_authorizer = _is_ws_session_active


@router.websocket("/ws/family")
async def family_websocket(websocket: WebSocket):
    if "token" in websocket.query_params or "ticket" in websocket.query_params:
        await websocket.close(code=1008)
        return

    await websocket.accept()
    subscribed = False
    try:
        ticket = await receive_ws_auth_ticket(websocket)
        claims = consume_ws_ticket_atomic(ticket)
        user_id = int(claims["user_id"])
        sid = str(claims["sid"]) if claims.get("sid") else None
        if sid is not None and not _is_ws_session_active(user_id, sid):
            await websocket.close(code=1008)
            return
        with SessionLocal() as db:
            user = db.get(User, user_id)
            if user is None or not user.is_active:
                await websocket.close(code=1008)
                return
            household_ids = list(
                db.scalars(select(HouseholdMember.household_id).where(HouseholdMember.user_id == user_id))
            )
        ws_manager_v2.connect_family(user_id, household_ids, websocket, sid=sid)
        subscribed = True
        await websocket.send_json({"type": "ready"})

        while True:
            raw = await asyncio.wait_for(websocket.receive_text(), timeout=55.0)
            if sid is not None and not _is_ws_session_active(user_id, sid):
                await websocket.close(code=1008)
                break
            try:
                msg = json.loads(raw)
            except (ValueError, TypeError):
                continue
            if isinstance(msg, dict) and msg.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except (WsAuthError, WsTicketError, ValueError, TypeError):
        try:
            await websocket.close(code=1008)
        except Exception:
            pass
    except (WebSocketDisconnect, asyncio.TimeoutError):
        pass
    finally:
        if subscribed:
            ws_manager_v2.disconnect_family(websocket)


def _event_occurred_at(occurred_ts: int, uptime_offset_ms: int, now: datetime) -> datetime:
    if occurred_ts > 0:
        return datetime.fromtimestamp(occurred_ts, tz=timezone.utc)
    return now - timedelta(milliseconds=uptime_offset_ms)


async def _handle_lumo_frame(
    hub_id: int,
    frame: dict,
    alerts_out: list[IncidentAlert] | None = None,
) -> list[tuple[int, dict, bool]]:
    ftype = frame.get("type")
    if ftype == "ping":
        await ws_manager_v2.send_to_hub(hub_id, {"type": "pong"})
        return []
    now = datetime.now(timezone.utc)
    broadcasts: list[tuple[int, dict, bool]] = []

    with SessionLocal() as db:
        hub = db.get(LumoHub, hub_id, with_for_update=True)
        if hub is None:
            return []
        household_id = hub.household_id
        if ftype == "hello":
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
            await ws_manager_v2.send_to_hub(hub_id, sync_msg)
            if changed:
                await ws_manager_v2.send_to_hub(hub_id, {"type": "sync_voices"})
            return []

        if ftype == "heartbeat":
            ev = apply_hub_telemetry(db, hub, frame, now, created_incidents=alerts_out)
            db.commit()
            if ev is not None and household_id is not None:
                broadcasts.append((household_id, ev, False))
            return broadcasts

        if ftype == "checkin_event":
            if hub.household_id is None:
                return []
            ev = CheckinEvent.model_validate(frame)
            occurred = _event_occurred_at(ev.occurred_at, ev.uptime_offset_ms, now)
            record_checkin(db, hub.household_id, occurred, ev.source, client_event_uuid=ev.event_uuid)
            hub.last_checkin_at = occurred
            household = db.get(Household, hub.household_id)
            summary = serialize_checkin_summary(db, household, now) if household is not None else None
            db.commit()
            if summary is not None:
                broadcasts.append((household_id, {"type": "checkin.recorded", "household_id": household_id, "checkin": summary}, False))
            return broadcasts

        if ftype == "safety_event":
            if hub.household_id is None:
                return []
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
                return []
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
            if created:
                broadcasts.append((
                    household_id,
                    {"type": "incident.triggered", "household_id": household_id, "incident_id": inc.id, "status": inc.status},
                    False,
                ))
                if alert is not None and alerts_out is not None:
                    alerts_out.append(alert)
            return broadcasts

        if ftype == "band_discovered":
            ev = build_band_discovered_event(hub.id, hub.household_id, frame)
            if ev is not None and hub.household_id is not None:
                broadcasts.append((hub.household_id, ev, True))
            return broadcasts

        if ftype == "local_ack" and hub.household_id is not None:
            append_audit(db, "HUB_LOCAL_ALARM_MUTED", household_id=hub.household_id, hub_id=hub.id)
            db.commit()
            return []

        if ftype == "voice_sync_ack" and hub.household_id is not None:
            vid = frame.get("voice_message_id")
            sha = frame.get("sha256")
            sync_status = frame.get("status", "synced")
            msg = db.get(VoiceMessage, vid, with_for_update=True) if type(vid) is int and sync_status == "synced" else None
            if msg is not None and msg.household_id == household_id and isinstance(sha, str) and len(sha) == 64:
                try:
                    metadata = await asyncio.to_thread(device_voice_metadata, hub, msg)
                except (OSError, V2ApiError):
                    return []
                if metadata["sha256"] != sha:
                    return []
                msg.synced_to_hub_at = now
                db.commit()
                broadcasts.append((household_id, {"type": "voice.synced", "household_id": household_id, "voice_message_id": vid}, False))
    return broadcasts


@router.websocket("/ws/lumo")
async def lumo_v2_websocket(websocket: WebSocket):
    if (
        "device_id" in websocket.query_params
        and "x-device-serial" not in {k.lower() for k in websocket.headers.keys()}
        and not settings.v2_strict
    ):
        await legacy_lumo_websocket(websocket, device_id=websocket.query_params["device_id"])
        return

    hub_id: int | None = None
    household_id: int | None = None
    serial = ""
    try:
        headers = parse_hub_headers(websocket.headers)
        serial = headers.serial
        with SessionLocal() as db:
            hub = db.scalar(select(LumoHub).where(LumoHub.serial_code == headers.serial))
            if hub is None:
                raise HubAuthError("HUB_NOT_FOUND")
            hub_id, household_id = hub.id, hub.household_id
            secret = decrypt_device_secret(hub.device_secret_enc, hub.serial_code)
            path = websocket.url.path + (f"?{websocket.url.query}" if websocket.url.query else "")
            store, boot_floor = get_nonce_store_for_bind(db.get_bind())
            verify_hub_signature(secret=secret, method="GET", path=path, headers=headers, body=b"", store=store, boot_floor=boot_floor)
    except (HubAuthError, SecretCryptoError):
        with SessionLocal() as db:
            ip_host = websocket.client.host if websocket.client else None
            append_audit(db, "HUB_WS_AUTH_FAILED", household_id=household_id, hub_id=hub_id, ip_masked=mask_ip(ip_host), metadata={"serial_code": serial})
            db.commit()
        await websocket.close(code=1008)
        return

    await websocket.accept()
    await ws_manager_v2.connect_hub(hub_id, serial, household_id, websocket)
    try:
        if not ws_manager_v2.is_current_hub(hub_id, websocket):
            return
        now = datetime.now(timezone.utc)
        with SessionLocal() as db:
            hub = db.get(LumoHub, hub_id)
            if hub is not None:
                ev = apply_hub_telemetry(db, hub, {}, now)
                sync_msg = build_sync_config(db, hub)
                db.commit()
            else:
                ev, sync_msg = None, None
        await websocket.send_json({"type": "ready", "serial_code": serial})
        if sync_msg is not None:
            await ws_manager_v2.send_to_hub(hub_id, sync_msg)
        if ev is not None and ev.get("household_id") is not None:
            await ws_manager_v2.broadcast_household(ev["household_id"], ev)

        while True:
            raw = await asyncio.wait_for(websocket.receive_text(), timeout=75.0)
            if not ws_manager_v2.is_current_hub(hub_id, websocket):
                break
            await ws_manager_v2.touch_hub(hub_id)
            if len(raw.encode()) > 16384:
                await websocket.close(code=1009)
                break
            try:
                frame = json.loads(raw)
            except (ValueError, TypeError):
                continue
            if not isinstance(frame, dict):
                continue
            alerts: list[IncidentAlert] = []
            try:
                events = await _handle_lumo_frame(hub_id, frame, alerts_out=alerts)
            except (ValidationError, ValueError, TypeError, LookupError, IncidentConflict):
                continue
            for hh_id, payload, owner_only in events:
                await ws_manager_v2.broadcast_household(hh_id, payload, owner_only=owner_only)
            for alert in alerts:
                await notify_incident_channels(SessionLocal, alert)
    except (WebSocketDisconnect, asyncio.TimeoutError, ValueError):
        pass
    finally:
        if ws_manager_v2.disconnect_hub(hub_id, websocket) and not ws_manager_v2.is_hub_connected(hub_id):
            off_ev = None
            with SessionLocal() as db:
                hub = db.get(LumoHub, hub_id)
                if hub is not None:
                    hub.is_online = False
                    off_ev = build_telemetry_snapshot(db, hub)
                    db.commit()
            if off_ev is not None and off_ev.get("household_id") is not None:
                await ws_manager_v2.broadcast_household(off_ev["household_id"], off_ev)
