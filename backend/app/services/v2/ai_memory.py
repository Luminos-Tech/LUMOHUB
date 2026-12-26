"""Per-hub/per-household isolated AI conversation history with Redis + RAM fallback."""
from __future__ import annotations

import json
import logging
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Callable

from redis.exceptions import RedisError

from app.core.config import settings
from app.services.v2.redis_state import get_sync_redis

DEFAULT_TTL_SECONDS = 1800.0
DEFAULT_MAX_TURNS = 10
DEFAULT_MAX_HUBS = 1000
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ConversationTurn:
    role: str
    text: str
    recorded_at: float


class AiMemoryStore:
    """Thread-safe, bounded conversation memory keyed by (household_id, hub_id).

    Backed by Redis when REDIS_URL is configured so multi-worker setups share state
    without disk/system.log persistence; falls back cleanly to in-process RAM.
    """

    def __init__(
        self,
        *,
        ttl_seconds: float = DEFAULT_TTL_SECONDS,
        max_turns: int = DEFAULT_MAX_TURNS,
        max_hubs: int = DEFAULT_MAX_HUBS,
        clock: Callable[[], float] = time.monotonic,
        use_redis: bool = True,
    ):
        self._ttl = ttl_seconds
        self._max_turns = max_turns
        self._max_hubs = max_hubs
        self._clock = clock
        self._use_redis = use_redis
        self._lock = threading.Lock()
        self._entries: dict[tuple[int | None, int], tuple[float, deque[ConversationTurn]]] = {}

    def _redis(self):
        if not self._use_redis or not settings.REDIS_URL.strip():
            return None
        return get_sync_redis(settings.REDIS_URL)

    def _redis_key(self, household_id: int | None, hub_id: int) -> str:
        prefix = (settings.REDIS_KEY_PREFIX or "lumo:v2").strip().rstrip(":")
        hh = "none" if household_id is None else str(household_id)
        return f"{prefix}:ai_mem:{hh}:{hub_id}"

    def _purge_locked(self, now: float) -> None:
        expired = [k for k, (ts, _) in self._entries.items() if now - ts > self._ttl]
        for k in expired:
            del self._entries[k]
        while len(self._entries) > self._max_hubs:
            oldest = min(self._entries.items(), key=lambda item: item[1][0])[0]
            del self._entries[oldest]

    def append_turn(self, household_id: int | None, hub_id: int, role: str, text: str) -> None:
        clean = " ".join((text or "").split())[:500]
        if not clean:
            return
        client = self._redis()
        if client is not None:
            rkey = self._redis_key(household_id, hub_id)
            ttl = max(60, int(self._ttl))
            max_items = self._max_turns * 2
            payload = json.dumps({"role": role, "text": clean, "recorded_at": time.time()}, ensure_ascii=False)
            try:
                pipe = client.pipeline()
                pipe.rpush(rkey, payload)
                pipe.ltrim(rkey, -max_items, -1)
                pipe.expire(rkey, ttl)
                pipe.execute()
                return
            except RedisError as exc:
                logger.warning("Redis ai_memory append fallback to RAM: %s", exc)
        now = self._clock()
        key = (household_id, hub_id)
        with self._lock:
            self._purge_locked(now)
            bucket = self._entries.get(key)
            if bucket is None:
                turns: deque[ConversationTurn] = deque(maxlen=self._max_turns * 2)
                self._entries[key] = (now, turns)
            else:
                _, turns = bucket
                self._entries[key] = (now, turns)
            turns.append(ConversationTurn(role=role, text=clean, recorded_at=now))

    def get_history(self, household_id: int | None, hub_id: int) -> list[ConversationTurn]:
        client = self._redis()
        if client is not None:
            rkey = self._redis_key(household_id, hub_id)
            try:
                raw_items = client.lrange(rkey, -(self._max_turns * 2), -1)
                turns: list[ConversationTurn] = []
                for raw in raw_items or []:
                    decoded = raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else str(raw)
                    item = json.loads(decoded)
                    turns.append(
                        ConversationTurn(
                            role=str(item.get("role", "user")),
                            text=str(item.get("text", "")),
                            recorded_at=float(item.get("recorded_at", 0.0)),
                        )
                    )
                return turns
            except (RedisError, ValueError, TypeError) as exc:
                logger.warning("Redis ai_memory read fallback to RAM: %s", exc)
        now = self._clock()
        key = (household_id, hub_id)
        with self._lock:
            self._purge_locked(now)
            bucket = self._entries.get(key)
            if bucket is None:
                return []
            _, turns = bucket
            return [t for t in turns if now - t.recorded_at <= self._ttl]

    def format_history(self, household_id: int | None, hub_id: int) -> str:
        lines = []
        for turn in self.get_history(household_id, hub_id):
            speaker = "Người dùng" if turn.role == "user" else "LUMO"
            lines.append(f"{speaker}: {turn.text}")
        return "\n".join(lines)

    def clear_hub(self, household_id: int | None, hub_id: int) -> None:
        client = self._redis()
        if client is not None:
            try:
                client.delete(self._redis_key(household_id, hub_id))
            except RedisError as exc:
                logger.warning("Redis ai_memory clear failed: %s", exc)
        with self._lock:
            self._entries.pop((household_id, hub_id), None)

    def purge_expired(self) -> int:
        now = self._clock()
        with self._lock:
            before = len(self._entries)
            self._purge_locked(now)
            return before - len(self._entries)


ai_memory = AiMemoryStore()
