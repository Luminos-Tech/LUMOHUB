"""Per-hub/per-household isolated in-memory AI conversation history with TTL."""
from __future__ import annotations

import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Callable

DEFAULT_TTL_SECONDS = 1800.0
DEFAULT_MAX_TURNS = 10
DEFAULT_MAX_HUBS = 1000


@dataclass(frozen=True)
class ConversationTurn:
    role: str
    text: str
    recorded_at: float


class AiMemoryStore:
    """Thread-safe, bounded RAM conversation memory keyed by (household_id, hub_id).

    Re-claiming a Hub into a different household naturally isolates prior history.
    Zero disk or system.log persistence for v2 voice conversations.
    """

    def __init__(
        self,
        *,
        ttl_seconds: float = DEFAULT_TTL_SECONDS,
        max_turns: int = DEFAULT_MAX_TURNS,
        max_hubs: int = DEFAULT_MAX_HUBS,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._ttl = ttl_seconds
        self._max_turns = max_turns
        self._max_hubs = max_hubs
        self._clock = clock
        self._lock = threading.Lock()
        self._entries: dict[tuple[int | None, int], tuple[float, deque[ConversationTurn]]] = {}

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
        with self._lock:
            self._entries.pop((household_id, hub_id), None)

    def purge_expired(self) -> int:
        now = self._clock()
        with self._lock:
            before = len(self._entries)
            self._purge_locked(now)
            return before - len(self._entries)


ai_memory = AiMemoryStore()
