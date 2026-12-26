"""WebSocket handlers for /ws/family (ws_ticket) and /ws/lumo (HMAC + legacy fallback)."""
from __future__ import annotations

import asyncio
import json
import logging
import time
from collections import deque
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError
from sqlalchemy import select

from app.core.config import settings
from app.core.security_v2 import (
    HubAuthError, SecretCryptoError, WsAuthError, WsTicketError, consume_ws_ticket_atomic,
    decrypt_device_secret, parse_hub_headers, receive_ws_auth_ticket, verify_hub_signature,
)
from app.crud.v2.household import list_accessible_household_ids, list_authorized_household_users, require_household_access
from app.crud.v2.incident import IncidentConflict
from app.crud.v2.session_audit import append_audit, is_session_family_active
from app.db.session import SessionLocal
from app.models.user import User
from app.models.v2 import LumoHub, UserSessionV2
from app.routes.v2._deps import get_nonce_store_for_bind, hub_auth_limiter, mask_ip
from app.routes.v2._hub_helpers import apply_hub_telemetry, build_sync_config, build_telemetry_snapshot
from app.routes.v2._ws_lumo_frames import handle_lumo_frame
from app.services.v2.push_payloads import IncidentAlert
from app.services.v2.web_push import notify_incident_channels
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter()
logger = logging.getLogger(__name__)
_FAMILY_WS_MAX_FRAME_BYTES = 2048
_SESSION_REVALIDATE_INTERVAL_SEC = 30.0
_FAMILY_FRAME_LIMIT = (30, 10.0)
_LUMO_FRAME_LIMIT = (60, 10.0)


def _allow_socket_frame(history: deque[float], now_mono: float, limit: int, window_sec: float) -> bool:
    cutoff = now_mono - window_sec
    while history and history[0] <= cutoff:
        history.popleft()
    if len(history) >= limit:
        return False
    history.append(now_mono)
    return True


def _has_household_access_sync(user_id: int, household_id: int, *, level: str) -> bool:
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is None or not user.is_active:
            return False
        try:
            require_household_access(db, household_id, user_id, level=level)
            return True
        except PermissionError:
            return False


def _batch_household_access_sync(household_id: int, user_ids: set[int], owner_only: bool) -> set[int]:
    with SessionLocal() as db:
        return list_authorized_household_users(db, household_id, user_ids, owner_only=owner_only)


def _is_ws_session_active(user_id: int, sid: str) -> bool:
    try:
        fid = UUID(sid)
    except ValueError:
        return False
    with SessionLocal() as db:
        return is_session_family_active(db, user_id=user_id, family_id=fid, now=datetime.now(timezone.utc))


def _batch_ws_sessions_active(pairs: set[tuple[int, str]]) -> set[tuple[int, str]]:
    parsed: dict[tuple[int, UUID], tuple[int, str]] = {}
    for uid, sid in pairs:
        try:
            parsed[(uid, UUID(sid))] = (uid, sid)
        except ValueError:
            continue
    if not parsed:
        return set()
    now = datetime.now(timezone.utc)
    fids = [fid for _, fid in parsed]
    uids = [uid for uid, _ in parsed]
    with SessionLocal() as db:
        rows = db.execute(
            select(UserSessionV2.user_id, UserSessionV2.family_id).where(
                UserSessionV2.user_id.in_(uids),
                UserSessionV2.family_id.in_(fids),
                UserSessionV2.revoked_at.is_(None),
                UserSessionV2.expires_at > now,
            )
        ).all()
    return {parsed[(uid, fid)] for uid, fid in rows if (uid, fid) in parsed}


ws_manager_v2.family_authorizer = lambda uid, hh_id: _has_household_access_sync(uid, hh_id, level="read")
ws_manager_v2.owner_authorizer = lambda uid, hh_id: _has_household_access_sync(uid, hh_id, level="owner")
ws_manager_v2.session_authorizer = _is_ws_session_active
ws_manager_v2.batch_authorizer = _batch_household_access_sync
ws_manager_v2.batch_session_authorizer = _batch_ws_sessions_active


def _load_family_ws_households(user_id: int, sid: str | None) -> list[int] | None:
    if sid is not None and not _is_ws_session_active(user_id, sid):
        return None
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is None or not user.is_active:
            return None
        return list_accessible_household_ids(db, user_id)


def _authenticate_hub_ws(headers_map, path: str, ip_host: str | None) -> tuple[int, int | None, str]:
    hub_id: int | None = None
    household_id: int | None = None
    serial = ""
    try:
        headers = parse_hub_headers(headers_map)
        serial = headers.serial
        if not hub_auth_limiter.allow(f"ws_dev:{ip_host or 'unknown'}:{serial}", 30, 60.0):
            raise HubAuthError("RATE_LIMITED")
        with SessionLocal() as db:
            hub = db.scalar(select(LumoHub).where(LumoHub.serial_code == headers.serial))
            if hub is None:
                raise HubAuthError("HUB_NOT_FOUND")
            hub_id, household_id = hub.id, hub.household_id
            secret = decrypt_device_secret(hub.device_secret_enc, hub.serial_code)
            store, boot_floor = get_nonce_store_for_bind(db.get_bind())
            verify_hub_signature(secret=secret, method="GET", path=path, headers=headers, body=b"", store=store, boot_floor=boot_floor)
            return hub_id, household_id, serial
    except (HubAuthError, SecretCryptoError) as exc:
        if exc.code != "RATE_LIMITED":
            if hub_id is not None:
                with SessionLocal() as db:
                    append_audit(
                        db, "HUB_WS_AUTH_FAILED", household_id=household_id, hub_id=hub_id,
                        ip_masked=mask_ip(ip_host), metadata={"serial_code": serial},
                    )
                    db.commit()
            else:
                logger.warning("Unknown Hub serial rejected on WS auth (%s)", serial or "missing")
        raise


def _mark_hub_connected_sync(hub_id: int, now: datetime) -> tuple[dict | None, dict | None]:
    with SessionLocal() as db:
        hub = db.get(LumoHub, hub_id)
        if hub is None:
            return None, None
        ev = apply_hub_telemetry(db, hub, {}, now)
        sync_msg = build_sync_config(db, hub)
        db.commit()
        return ev, sync_msg


def _mark_hub_offline_sync(hub_id: int) -> dict | None:
    with SessionLocal() as db:
        hub = db.get(LumoHub, hub_id)
        if hub is None:
            return None
        hub.is_online = False
        ev = build_telemetry_snapshot(db, hub)
        db.commit()
        return ev


@router.websocket("/ws/family")
async def family_websocket(websocket: WebSocket):
    if "token" in websocket.query_params or "ticket" in websocket.query_params:
        await websocket.close(code=1008)
        return
    await websocket.accept()
    subscribed = False
    try:
        ticket = await receive_ws_auth_ticket(websocket)
        claims = await asyncio.to_thread(consume_ws_ticket_atomic, ticket)
        user_id = int(claims["user_id"])
        sid = str(claims["sid"]) if claims.get("sid") else None
        household_ids = await asyncio.to_thread(_load_family_ws_households, user_id, sid)
        if household_ids is None:
            await websocket.close(code=1008)
            return
        evicted = ws_manager_v2.connect_family(user_id, household_ids, websocket, sid=sid)
        subscribed = True
        if evicted:
            await ws_manager_v2._close_sockets(evicted, code=1008)
        await websocket.send_json({"type": "ready"})

        loop = asyncio.get_running_loop()
        last_session_check = loop.time()
        frame_times: deque[float] = deque()
        while True:
            raw = await asyncio.wait_for(websocket.receive_text(), timeout=55.0)
            if len(raw.encode("utf-8")) > _FAMILY_WS_MAX_FRAME_BYTES:
                await websocket.close(code=1009)
                break
            now_mono = loop.time()
            if not _allow_socket_frame(frame_times, now_mono, *_FAMILY_FRAME_LIMIT):
                await websocket.close(code=1008)
                break
            if sid is not None and (now_mono - last_session_check) >= _SESSION_REVALIDATE_INTERVAL_SEC:
                if not await asyncio.to_thread(_is_ws_session_active, user_id, sid):
                    await websocket.close(code=1008)
                    break
                last_session_check = now_mono
            try:
                msg = json.loads(raw)
            except (ValueError, TypeError):
                continue
            if isinstance(msg, dict) and msg.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WsTicketError:
        try:
            await websocket.close(code=4401)
        except Exception:
            pass
    except (WsAuthError, ValueError, TypeError):
        try:
            await websocket.close(code=1008)
        except Exception:
            pass
    except (WebSocketDisconnect, asyncio.TimeoutError):
        pass
    finally:
        if subscribed:
            ws_manager_v2.disconnect_family(websocket)


@router.websocket("/ws/lumo")
async def lumo_v2_websocket(websocket: WebSocket):
    if (
        "device_id" in websocket.query_params
        and "x-device-serial" not in {k.lower() for k in websocket.headers.keys()}
        and settings.ENABLE_LEGACY_V1
        and not settings.v2_strict
        and not settings.is_production
    ):
        from app.websocket.routes import lumo_websocket as legacy_lumo_websocket

        await legacy_lumo_websocket(websocket, device_id=websocket.query_params["device_id"])
        return
    ip_host = websocket.client.host if websocket.client else None
    if not await asyncio.to_thread(hub_auth_limiter.allow, f"ws_ip:{ip_host or 'unknown'}", 60, 60.0):
        await websocket.close(code=1008)
        return
    path = websocket.url.path + (f"?{websocket.url.query}" if websocket.url.query else "")
    try:
        hub_id, household_id, serial = await asyncio.to_thread(_authenticate_hub_ws, dict(websocket.headers), path, ip_host)
    except (HubAuthError, SecretCryptoError):
        await websocket.close(code=1008)
        return

    await websocket.accept()
    await ws_manager_v2.connect_hub(hub_id, serial, household_id, websocket)
    try:
        if not ws_manager_v2.is_current_hub(hub_id, websocket):
            return
        ev, sync_msg = await asyncio.to_thread(_mark_hub_connected_sync, hub_id, datetime.now(timezone.utc))
        await websocket.send_json({"type": "ready", "serial_code": serial})
        if sync_msg is not None:
            await ws_manager_v2.send_to_hub(hub_id, sync_msg)
        if ev is not None and ev.get("household_id") is not None:
            await ws_manager_v2.broadcast_household(ev["household_id"], ev)

        loop = asyncio.get_running_loop()
        frame_times: deque[float] = deque()
        while True:
            raw = await asyncio.wait_for(websocket.receive_text(), timeout=75.0)
            if not ws_manager_v2.is_current_hub(hub_id, websocket):
                break
            await ws_manager_v2.touch_hub(hub_id)
            if len(raw.encode("utf-8")) > 16384:
                await websocket.close(code=1009)
                break
            if not _allow_socket_frame(frame_times, loop.time(), *_LUMO_FRAME_LIMIT):
                await websocket.close(code=1008)
                break
            try:
                frame = json.loads(raw)
            except (ValueError, TypeError):
                continue
            if not isinstance(frame, dict):
                continue
            alerts: list[IncidentAlert] = []
            try:
                events = await handle_lumo_frame(hub_id, frame, alerts_out=alerts, session_factory=SessionLocal)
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
            off_ev = await asyncio.to_thread(_mark_hub_offline_sync, hub_id)
            if off_ev is not None and off_ev.get("household_id") is not None:
                await ws_manager_v2.broadcast_household(off_ev["household_id"], off_ev)
