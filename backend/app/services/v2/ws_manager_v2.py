"""WebSocket connection manager for /ws/family and /ws/lumo with Redis Pub/Sub (Phase 3.2)."""
from __future__ import annotations

import asyncio
import hashlib
import json
from dataclasses import dataclass
from typing import Any, Callable

from fastapi import WebSocket

from app.services.v2.tts_jobs import V2TtsJobStore, v2_tts_jobs
from app.services.v2.ws_pubsub import WsPubSubBridge


MAX_FAMILY_SOCKETS_PER_USER = 10


@dataclass
class _HubConn:
    websocket: WebSocket
    serial_code: str
    household_id: int | None
    last_sync_hash: str | None = None


class FamilyHubWsManager:
    def __init__(self, *, redis_url: str | None = None, key_prefix: str | None = None):
        self._family_by_hh: dict[int, set[WebSocket]] = {}
        self._family_meta: dict[WebSocket, tuple[int, set[int]]] = {}
        self._family_sids: dict[WebSocket, str | None] = {}
        self._family_user_order: dict[int, list[WebSocket]] = {}
        self._hubs: dict[int, _HubConn] = {}
        self.family_authorizer: Callable[[int, int], bool] | None = None
        self.owner_authorizer: Callable[[int, int], bool] | None = None
        self.session_authorizer: Callable[[int, str], bool] | None = None
        self.batch_authorizer: Callable[[int, set[int], bool], set[int]] | None = None
        self.batch_session_authorizer: Callable[[set[tuple[int, str]]], set[tuple[int, str]]] | None = None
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
    ) -> list[WebSocket]:
        try:
            self._loop = asyncio.get_running_loop()
        except RuntimeError:
            pass
        hh_set = set(household_ids)
        self._family_meta[websocket] = (user_id, hh_set)
        self._family_sids[websocket] = sid
        for hh_id in hh_set:
            self._family_by_hh.setdefault(hh_id, set()).add(websocket)
        order = self._family_user_order.setdefault(user_id, [])
        if websocket not in order:
            order.append(websocket)
        evicted: list[WebSocket] = []
        while len(order) > MAX_FAMILY_SOCKETS_PER_USER:
            oldest = order[0]
            self.disconnect_family(oldest)
            evicted.append(oldest)
        return evicted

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
        user_id, hh_set = meta
        order = self._family_user_order.get(user_id)
        if order is not None:
            self._family_user_order[user_id] = [ws for ws in order if ws is not websocket]
            if not self._family_user_order[user_id]:
                self._family_user_order.pop(user_id, None)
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
        matched = [ws for ws, meta in list(self._family_meta.items()) if meta[0] == user_id and self._family_sids.get(ws) == sid]
        for ws in matched:
            self.disconnect_family(ws)
        return matched

    def _pop_user_sockets(self, user_id: int) -> list[WebSocket]:
        matched = [ws for ws, meta in list(self._family_meta.items()) if meta[0] == user_id]
        for ws in matched:
            self.disconnect_family(ws)
        return matched

    def revoke_family_session(self, user_id: int, sid: str) -> int:
        matched, loop = self._pop_family_session_sockets(user_id, sid), self._loop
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

    def _authorize_candidates_sync(
        self, household_id: int, candidates: list[tuple[WebSocket, int, str | None]], owner_only: bool
    ) -> tuple[set[tuple[int, str]], set[int], set[int]]:
        sid_pairs = {(uid, sid) for _, uid, sid in candidates if sid is not None}
        if self.batch_session_authorizer is not None and sid_pairs:
            active_sids = self.batch_session_authorizer(sid_pairs)
        elif self.session_authorizer is not None and sid_pairs:
            active_sids = {pair for pair in sid_pairs if self.session_authorizer(pair[0], pair[1])}
        else:
            active_sids = sid_pairs
        uids = {uid for _, uid, _ in candidates}
        if self.batch_authorizer is not None:
            fam_uids = self.batch_authorizer(household_id, uids, False)
            own_uids = self.batch_authorizer(household_id, fam_uids, True) if owner_only else fam_uids
        else:
            fam_uids = {uid for uid in uids if self.family_authorizer is not None and self.family_authorizer(uid, household_id)}
            own_uids = {uid for uid in fam_uids if self.owner_authorizer is not None and self.owner_authorizer(uid, household_id)} if owner_only else fam_uids
        return active_sids, fam_uids, own_uids

    async def _broadcast_household_local(self, household_id: int, payload: dict[str, Any], *, owner_only: bool = False) -> int:
        candidates = [
            (ws, meta[0], self._family_sids.get(ws))
            for ws in list(self._family_by_hh.get(household_id, ()))
            if (meta := self._family_meta.get(ws)) is not None and household_id in meta[1]
        ]
        if not candidates:
            return 0
        active_sids, fam_uids, own_uids = await asyncio.to_thread(self._authorize_candidates_sync, household_id, candidates, owner_only)
        sent = 0
        for ws, uid, sid in candidates:
            try:
                if sid is not None and (uid, sid) not in active_sids:
                    self.disconnect_family(ws)
                    await self._close_sockets([ws])
                    continue
                if uid not in fam_uids:
                    meta = self._family_meta.get(ws)
                    if meta is not None:
                        self.update_family_households(ws, meta[1] - {household_id})
                    continue
                if owner_only and uid not in own_uids:
                    continue
                await ws.send_json(payload)
                sent += 1
            except Exception:
                self.disconnect_family(ws)
        return sent

    async def broadcast_household(self, household_id: int, payload: dict[str, Any], *, owner_only: bool = False) -> int:
        sent = await self._broadcast_household_local(household_id, payload, owner_only=owner_only)
        await self._bridge.publish_async({"op": "broadcast_household", "household_id": household_id, "payload": payload, "owner_only": owner_only})
        return sent

    async def connect_hub(self, hub_id: int, serial_code: str, household_id: int | None, websocket: WebSocket) -> None:
        previous = self._hubs.get(hub_id)
        self._hubs[hub_id] = _HubConn(websocket, serial_code, household_id)
        if previous is not None and previous.websocket is not websocket:
            await self._close_sockets([previous.websocket], code=1000)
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

    async def update_hub_household_async(self, hub_id: int, household_id: int | None) -> None:
        conn = self._hubs.get(hub_id)
        if conn is not None:
            conn.household_id = household_id
        await self._bridge.publish_async({"op": "update_hub_household", "hub_id": hub_id, "household_id": household_id})

    def disconnect_hub(self, hub_id: int, websocket: WebSocket) -> bool:
        current = self._hubs.get(hub_id)
        if current is None or current.websocket is not websocket:
            return False
        self._hubs.pop(hub_id, None)
        self._bridge.release_hub_owner_sync(hub_id)
        return True

    def is_hub_connected(self, hub_id: int) -> bool:
        return hub_id in self._hubs or self._bridge.has_hub_owner_sync(hub_id)

    async def is_hub_connected_async(self, hub_id: int) -> bool:
        return hub_id in self._hubs or await self._bridge.has_hub_owner(hub_id)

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

    @staticmethod
    def _sync_digest(payload: dict[str, Any]) -> str | None:
        if payload.get("type") != "sync_config":
            return None
        return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()

    async def send_to_hub(self, hub_id: int, payload: dict[str, Any], *, dedupe: bool = False) -> bool:
        digest = self._sync_digest(payload)
        conn = self._hubs.get(hub_id)
        if dedupe and digest is not None and conn is not None and conn.last_sync_hash == digest:
            return True
        if await self._send_to_hub_local(hub_id, payload):
            if digest is not None and conn is not None and self._hubs.get(hub_id) is conn:
                conn.last_sync_hash = digest
            return True
        if await self._bridge.has_hub_owner(hub_id):
            return await self._bridge.publish_async({"op": "send_to_hub", "hub_id": hub_id, "payload": payload})
        return False

ws_manager_v2 = FamilyHubWsManager()
__all__ = ["FamilyHubWsManager", "V2TtsJobStore", "v2_tts_jobs", "ws_manager_v2"]
