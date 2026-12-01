"""Bounded PCM24k TTS job store: Redis-shared across workers with in-RAM fallback."""
from __future__ import annotations

import secrets
import threading
import time
from datetime import datetime
from typing import Callable

from app.core.config import settings
from app.services.v2.redis_state import RedisTtsJobStore, get_sync_redis


def hub_tts_scope(hub_id: int, claimed_at: datetime | None) -> str:
    assignment = claimed_at.isoformat() if claimed_at is not None else "legacy"
    return f"{hub_id}:{assignment}"


class V2TtsJobStore:
    """Bounded PCM24k TTS job store: Redis-shared across workers, in-RAM fallback."""

    def __init__(
        self,
        *,
        ttl_seconds: float = 300.0,
        max_jobs: int = 200,
        clock: Callable[[], float] = time.monotonic,
        redis_url: str | None = None,
        key_prefix: str | None = None,
    ):
        self._ttl = ttl_seconds
        self._max_jobs = max_jobs
        self._clock = clock
        self._explicit_redis_url = redis_url
        self._explicit_key_prefix = key_prefix
        self._lock = threading.Lock()
        self._jobs: dict[str, tuple[float, int | str, bytes]] = {}

    def _redis_store(self) -> RedisTtsJobStore | None:
        raw_url = self._explicit_redis_url if self._explicit_redis_url is not None else settings.REDIS_URL
        url = (raw_url or "").strip()
        if not url:
            return None
        client = get_sync_redis(url)
        if client is None:
            return None
        prefix = self._explicit_key_prefix if self._explicit_key_prefix is not None else settings.REDIS_KEY_PREFIX
        return RedisTtsJobStore(client, prefix=prefix or "lumo:v2", ttl_seconds=int(self._ttl))

    def _purge_locked(self, now: float) -> None:
        expired = [k for k, (exp, _, _) in self._jobs.items() if exp <= now]
        for k in expired:
            del self._jobs[k]
        while len(self._jobs) >= self._max_jobs:
            oldest = min(self._jobs.items(), key=lambda item: item[1][0])[0]
            del self._jobs[oldest]

    def put(self, hub_id: int | str, pcm_bytes: bytes) -> str:
        rstore = self._redis_store()
        if rstore is not None:
            return rstore.put(hub_id, pcm_bytes)
        job_id = secrets.token_urlsafe(16)
        now = self._clock()
        with self._lock:
            self._purge_locked(now)
            self._jobs[job_id] = (now + self._ttl, hub_id, pcm_bytes)
        return job_id

    def get(self, hub_id: int | str, job_id: str) -> bytes | None:
        rstore = self._redis_store()
        if rstore is not None:
            return rstore.get(hub_id, job_id)
        now = self._clock()
        with self._lock:
            self._purge_locked(now)
            entry = self._jobs.get(job_id)
            if entry is None or entry[1] != hub_id:
                return None
            return entry[2]


v2_tts_jobs = V2TtsJobStore()
