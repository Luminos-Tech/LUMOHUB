"""WebSocket connection manager for /ws/family and /ws/lumo with Redis Pub/Sub (Phase 3.2)."""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from typing import Any, Callable

from fastapi import WebSocket

from app.services.v2.tts_jobs import V2TtsJobStore, v2_tts_jobs
from app.services.v2.ws_pubsub import WsPubSubBridge


@dataclass
class _HubConn:
    websocket: WebSocket
    serial_code: str
    household_id: int | None
    pending_futures: dict[str, asyncio.Future[Any]] = field(default_factory=dict)


class FamilyHubWsManager:
    def __init__(self, *, redis_url: str | None = None, key_prefix: str | None = None):
        self._family_by_hh: dict[int, set[WebSocket]] = {}
        self._family_meta: dict[WebSocket, tuple[int, set[int]]] = {}
        self._family_sids: dict[WebSocket, str | None] = {}
        self._hubs: dict[int, _HubConn] = {}
        self.family_authorizer: Callable[[int, int], bool] | None = None
        self.owner_authorizer: Callable[[int, int], bool] | None = None
        self.session_authorizer: Callable[[int, str], bool] | None = None
        self._bridge = WsPubSubBridge(redis_url=redis_url, key_prefix=key_prefix)
        self._loop: asyncio.AbstractEventLoop | None = None

    async def start_pubsub(self) -> bool:
        try:
            self._loop = asyncio.get_running_loop()
        except RuntimeError:
            pass
        return await self._bridge.start(self._handle_remote_event)

    async def stop_pubsub(self) -> None:
        await self._bridge.stop()

    async def _handle_remote_event(self, data: dict[str, Any]) -> None:
        op = data.get("op")
        if op == "broadcast_household":
            hh_id, payload = data.get("household_id"), data.get("payload")
            if isinstance(hh_id, int) and isinstance(payload, dict):
                await self._broadcast_household_local(hh_id, payload, owner_only=bool(data.get("owner_only", False)))
        elif op == "send_to_hub":
            hub_id, payload = data.get("hub_id"), data.get("payload")
            if isinstance(hub_id, int) and isinstance(payload, dict):
                await self._send_to_hub_local(hub_id, payload)
        elif op == "hub_replaced":
            hub_id = data.get("hub_id")
            if isinstance(hub_id, int):
                previous = self._hubs.pop(hub_id, None)
                if previous is not None:
                    self._cancel_futures(previous)
                    try:
                        await previous.websocket.close(code=1000)
                    except Exception:
                        pass
        elif op == "update_hub_household":
            hub_id, hh_id = data.get("hub_id"), data.get("household_id")
            if isinstance(hub_id, int) and hub_id in self._hubs:
                self._hubs[hub_id].household_id = hh_id
        elif op == "revoke_family_session":
            uid, sid = data.get("user_id"), data.get("sid")
            if isinstance(uid, int) and isinstance(sid, str):
                await self._close_sockets(self._pop_family_session_sockets(uid, sid))
        elif op == "revoke_user_sessions":
            uid = data.get("user_id")
            if isinstance(uid, int):
                await self._close_sockets(self._pop_user_sockets(uid))

    def connect_family(
        self,
        user_id: int,
        household_ids: list[int] | set[int],
        websocket: WebSocket,
        *,
        sid: str | None = None,
    ) -> None:
        try:
            self._loop = asyncio.get_running_loop()
        except RuntimeError:
            pass
        hh_set = set(household_ids)
        self._family_meta[websocket] = (user_id, hh_set)
        self._family_sids[websocket] = sid
        for hh_id in hh_set:
            self._family_by_hh.setdefault(hh_id, set()).add(websocket)

    def update_family_households(self, websocket: WebSocket, household_ids: list[int] | set[int]) -> None:
        meta = self._family_meta.get(websocket)
        if meta is None:
            return
        user_id, old_set = meta
        new_set = set(household_ids)
        for hh_id in old_set - new_set:
            peers = self._family_by_hh.get(hh_id)
            if peers:
                peers.discard(websocket)
                if not peers:
                    self._family_by_hh.pop(hh_id, None)
        for hh_id in new_set - old_set:
            self._family_by_hh.setdefault(hh_id, set()).add(websocket)
        self._family_meta[websocket] = (user_id, new_set)

    def disconnect_family(self, websocket: WebSocket) -> None:
        self._family_sids.pop(websocket, None)
        meta = self._family_meta.pop(websocket, None)
        if meta is None:
            return
        _, hh_set = meta
        for hh_id in hh_set:
            peers = self._family_by_hh.get(hh_id)
            if peers:
                peers.discard(websocket)
                if not peers:
                    self._family_by_hh.pop(hh_id, None)

    @staticmethod
    async def _close_sockets(sockets: list[WebSocket], code: int = 1008) -> None:
        for ws in sockets:
            try:
                await ws.close(code=code)
            except Exception:
                pass

    def _pop_family_session_sockets(self, user_id: int, sid: str) -> list[WebSocket]:
        matched: list[WebSocket] = []
        for ws, meta in list(self._family_meta.items()):
            if meta[0] == user_id and self._family_sids.get(ws) == sid:
                self.disconnect_family(ws)
                matched.append(ws)
        return matched

    def _pop_user_sockets(self, user_id: int) -> list[WebSocket]:
        matched: list[WebSocket] = []
        for ws, meta in list(self._family_meta.items()):
            if meta[0] == user_id:
                self.disconnect_family(ws)
                matched.append(ws)
        return matched

    def revoke_family_session(self, user_id: int, sid: str) -> int:
        matched = self._pop_family_session_sockets(user_id, sid)
        loop = self._loop
        if matched and loop is not None and loop.is_running():
            try:
                loop.call_soon_threadsafe(lambda s=matched: loop.create_task(self._close_sockets(s)))
            except RuntimeError:
                pass
        self._bridge.publish_sync({"op": "revoke_family_session", "user_id": user_id, "sid": sid})
        return len(matched)

    async def revoke_family_session_async(self, user_id: int, sid: str) -> int:
        matched = self._pop_family_session_sockets(user_id, sid)
        await self._close_sockets(matched)
        await self._bridge.publish_async({"op": "revoke_family_session", "user_id": user_id, "sid": sid})
        return len(matched)

    async def revoke_user_sessions(self, user_id: int) -> int:
        matched = self._pop_user_sockets(user_id)
        await self._close_sockets(matched)
        await self._bridge.publish_async({"op": "revoke_user_sessions", "user_id": user_id})
        return len(matched)

    async def _broadcast_household_local(
        self,
        household_id: int,
        payload: dict[str, Any],
        *,
        owner_only: bool = False,
    ) -> int:
        sockets = list(self._family_by_hh.get(household_id, ()))
        sent = 0
        for ws in sockets:
            try:
                meta = self._family_meta.get(ws)
                if meta is None or household_id not in meta[1]:
                    continue
                sid = self._family_sids.get(ws)
                if sid is not None and self.session_authorizer is not None and not self.session_authorizer(meta[0], sid):
                    self.disconnect_family(ws)
                    try:
                        await ws.close(code=1008)
                    except Exception:
                        pass
                    continue
                if self.family_authorizer is None or not self.family_authorizer(meta[0], household_id):
                    self.update_family_households(ws, meta[1] - {household_id})
                    continue
                if owner_only and (self.owner_authorizer is None or not self.owner_authorizer(meta[0], household_id)):
                    continue
                await ws.send_json(payload)
                sent += 1
            except Exception:
                self.disconnect_family(ws)
        return sent

    async def broadcast_household(
        self,
        household_id: int,
        payload: dict[str, Any],
        *,
        owner_only: bool = False,
    ) -> int:
        sent = await self._broadcast_household_local(household_id, payload, owner_only=owner_only)
        await self._bridge.publish_async(
            {"op": "broadcast_household", "household_id": household_id, "payload": payload, "owner_only": owner_only}
        )
        return sent

    async def connect_hub(
        self,
        hub_id: int,
        serial_code: str,
        household_id: int | None,
        websocket: WebSocket,
    ) -> None:
        previous = self._hubs.get(hub_id)
        self._hubs[hub_id] = _HubConn(websocket, serial_code, household_id)
        if previous is not None and previous.websocket is not websocket:
            self._cancel_futures(previous)
            try:
                await previous.websocket.close(code=1000)
            except Exception:
                pass
        await self._bridge.claim_hub_owner(hub_id)
        await self._bridge.publish_async({"op": "hub_replaced", "hub_id": hub_id})

    async def touch_hub(self, hub_id: int) -> None:
        if hub_id in self._hubs:
            await self._bridge.touch_hub_owner(hub_id)

    def is_current_hub(self, hub_id: int, websocket: WebSocket) -> bool:
        current = self._hubs.get(hub_id)
        return current is not None and current.websocket is websocket

    def update_hub_household(self, hub_id: int, household_id: int | None) -> None:
        conn = self._hubs.get(hub_id)
        if conn is not None:
            conn.household_id = household_id
        self._bridge.publish_sync({"op": "update_hub_household", "hub_id": hub_id, "household_id": household_id})

    def disconnect_hub(self, hub_id: int, websocket: WebSocket) -> bool:
        current = self._hubs.get(hub_id)
        if current is None or current.websocket is not websocket:
            return False
        self._hubs.pop(hub_id, None)
        self._cancel_futures(current)
        self._bridge.release_hub_owner_sync(hub_id)
        return True

    def is_hub_connected(self, hub_id: int) -> bool:
        return hub_id in self._hubs or self._bridge.has_hub_owner_sync(hub_id)

    async def _send_to_hub_local(self, hub_id: int, payload: dict[str, Any]) -> bool:
        conn = self._hubs.get(hub_id)
        if conn is None:
            return False
        try:
            await conn.websocket.send_json(payload)
            return True
        except Exception:
            self.disconnect_hub(hub_id, conn.websocket)
            return False

    async def send_to_hub(self, hub_id: int, payload: dict[str, Any]) -> bool:
        if await self._send_to_hub_local(hub_id, payload):
            return True
        if await self._bridge.has_hub_owner(hub_id):
            return await self._bridge.publish_async({"op": "send_to_hub", "hub_id": hub_id, "payload": payload})
        return False

    @staticmethod
    def _cancel_futures(conn: _HubConn) -> None:
        for fut in conn.pending_futures.values():
            if not fut.done():
                fut.cancel()
        conn.pending_futures.clear()


ws_manager_v2 = FamilyHubWsManager()
__all__ = ["FamilyHubWsManager", "V2TtsJobStore", "v2_tts_jobs", "ws_manager_v2"]
