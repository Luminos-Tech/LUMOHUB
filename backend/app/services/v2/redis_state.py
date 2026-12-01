"""Redis-backed distributed state primitives for multi-worker v2 scaling (Phase 3.2)."""
from __future__ import annotations

import json
import os
import secrets
import threading
from typing import Any

import redis
from redis.exceptions import RedisError

from app.core.config import settings
from app.core.security_v2 import (
    NONCE_TTL_SECONDS,
    WS_TICKET_TTL_SECONDS,
    HubAuthError,
    WsTicketError,
    sha256_hex,
)

_CLIENTS_LOCK = threading.Lock()
_SYNC_CLIENTS: dict[tuple[str, int], redis.Redis] = {}

_CONSUME_TICKET_LUA = """
local val = redis.call('GET', KEYS[1])
if val then
  redis.call('DEL', KEYS[1])
end
return val
"""

_RL_ALLOW_LUA = """
local t = redis.call('TIME')
local now_ms = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local win_ms = tonumber(ARGV[1])
local lim = tonumber(ARGV[2])
local rec = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now_ms - win_ms)
local cnt = redis.call('ZCARD', KEYS[1])
if cnt >= lim then
  return 0
end
if rec == 1 then
  redis.call('ZADD', KEYS[1], now_ms, member)
  redis.call('PEXPIRE', KEYS[1], win_ms + 1000)
end
return 1
"""

_RL_COUNT_LUA = """
local t = redis.call('TIME')
local now_ms = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local win_ms = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now_ms - win_ms)
return redis.call('ZCARD', KEYS[1])
"""

_LOCK_ACQUIRE_LUA = """
local cur = redis.call('GET', KEYS[1])
if (not cur) or (cur == ARGV[1]) then
  redis.call('SET', KEYS[1], ARGV[1], 'EX', tonumber(ARGV[2]))
  return 1
end
return 0
"""

_LOCK_RELEASE_LUA = """
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
"""


def get_sync_redis(redis_url: str | None = None) -> redis.Redis | None:
    url = (redis_url if redis_url is not None else settings.REDIS_URL or "").strip()
    if not url:
        return None
    cache_key = (url, os.getpid())
    with _CLIENTS_LOCK:
        client = _SYNC_CLIENTS.get(cache_key)
        if client is None:
            client = redis.Redis.from_url(
                url,
                decode_responses=False,
                socket_connect_timeout=2.0,
                socket_timeout=2.0,
                health_check_interval=30,
            )
            _SYNC_CLIENTS[cache_key] = client
        return client


def close_sync_redis() -> None:
    with _CLIENTS_LOCK:
        clients = list(_SYNC_CLIENTS.values())
        _SYNC_CLIENTS.clear()
    for client in clients:
        try:
            client.close()
        except Exception:
            pass


class RedisNonceStore:
    """Atomic cross-worker Hub HMAC nonce store using Redis SET NX EX."""

    def __init__(self, client: redis.Redis, *, prefix: str = "lumo:v2"):
        self._client = client
        self._prefix = prefix.rstrip(":")

    def claim(self, key: str, ttl_seconds: int = NONCE_TTL_SECONDS) -> bool:
        digest = sha256_hex(key)
        rkey = f"{self._prefix}:nonce:{digest}"
        try:
            return bool(self._client.set(rkey, b"1", nx=True, ex=max(1, int(ttl_seconds))))
        except RedisError as exc:
            raise HubAuthError("HUB_NONCE_STORE_UNAVAILABLE") from exc


class RedisWsTicketStore:
    """Atomic single-use WebSocket ticket store shared across uvicorn workers."""

    def __init__(self, client: redis.Redis, *, prefix: str = "lumo:v2"):
        self._client = client
        self._prefix = prefix.rstrip(":")

    def _key(self, ticket: str) -> str:
        return f"{self._prefix}:ws_ticket:{sha256_hex(ticket)}"

    def issue(self, claims: dict[str, Any], ttl_seconds: int = WS_TICKET_TTL_SECONDS) -> str:
        ticket = secrets.token_urlsafe(32)
        payload = json.dumps(claims, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        try:
            self._client.set(self._key(ticket), payload, ex=max(1, int(ttl_seconds)))
        except RedisError as exc:
            raise WsTicketError("WS_TICKET_UNAVAILABLE") from exc
        return ticket

    def consume(self, ticket: str) -> dict[str, Any]:
        if not isinstance(ticket, str) or not ticket:
            raise WsTicketError("WS_TICKET_INVALID")
        try:
            raw = self._client.eval(_CONSUME_TICKET_LUA, 1, self._key(ticket))
        except RedisError as exc:
            raise WsTicketError("WS_TICKET_UNAVAILABLE") from exc
        if raw is None:
            raise WsTicketError("WS_TICKET_INVALID")
        try:
            data = json.loads(raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else str(raw))
        except (ValueError, TypeError) as exc:
            raise WsTicketError("WS_TICKET_INVALID") from exc
        if not isinstance(data, dict):
            raise WsTicketError("WS_TICKET_INVALID")
        return data


class RedisSlidingWindowLimiter:
    """Atomic sliding-window rate limiter backed by Redis ZSET + server TIME."""

    def __init__(self, client: redis.Redis, *, prefix: str = "lumo:v2:rl"):
        self._client = client
        self._prefix = prefix.rstrip(":")

    def _key(self, key: str) -> str:
        return f"{self._prefix}:{sha256_hex(key)}"

    def allow(self, key: str, limit: int, window_seconds: float, *, record: bool = True) -> bool:
        win_ms = max(1, int(round(window_seconds * 1000)))
        member = f"{win_ms}:{secrets.token_hex(8)}"
        try:
            res = self._client.eval(
                _RL_ALLOW_LUA,
                1,
                self._key(key),
                win_ms,
                max(1, int(limit)),
                1 if record else 0,
                member,
            )
            return bool(int(res))
        except RedisError:
            return True

    def count(self, key: str, window_seconds: float) -> int:
        win_ms = max(1, int(round(window_seconds * 1000)))
        try:
            res = self._client.eval(_RL_COUNT_LUA, 1, self._key(key), win_ms)
            return int(res)
        except RedisError:
            return 0

    def reset(self, key: str) -> None:
        try:
            self._client.delete(self._key(key))
        except RedisError:
            pass


class RedisTtsJobStore:
    """Shared cross-worker PCM TTS payload store scoped by hub_id with TTL."""

    def __init__(self, client: redis.Redis, *, prefix: str = "lumo:v2", ttl_seconds: int = 300):
        self._client = client
        self._prefix = prefix.rstrip(":")
        self._ttl = max(1, int(ttl_seconds))

    def _key(self, hub_id: int | str, job_id: str) -> str:
        return f"{self._prefix}:tts_job:{hub_id}:{job_id}"

    def put(self, hub_id: int | str, pcm_bytes: bytes) -> str:
        job_id = secrets.token_urlsafe(16)
        try:
            self._client.set(self._key(hub_id, job_id), pcm_bytes, ex=self._ttl)
        except RedisError:
            return ""
        return job_id

    def get(self, hub_id: int | str, job_id: str) -> bytes | None:
        try:
            raw = self._client.get(self._key(hub_id, job_id))
        except RedisError:
            return None
        if raw is None:
            return None
        return bytes(raw)


class RedisLeaderLock:
    """Distributed lease lock for single-leader APScheduler across workers."""

    def __init__(
        self,
        client: redis.Redis,
        *,
        key: str = "lumo:v2:scheduler:leader",
        ttl_seconds: int = 90,
        owner_id: str | None = None,
    ):
        self._client = client
        self._key = key
        self._ttl = max(5, int(ttl_seconds))
        self.owner_id = owner_id or f"{os.getpid()}:{secrets.token_hex(8)}"

    def acquire(self) -> bool:
        try:
            res = self._client.eval(_LOCK_ACQUIRE_LUA, 1, self._key, self.owner_id, self._ttl)
            return bool(int(res))
        except RedisError:
            return False

    def release(self) -> bool:
        try:
            res = self._client.eval(_LOCK_RELEASE_LUA, 1, self._key, self.owner_id)
            return bool(int(res))
        except RedisError:
            return False

    def current_owner(self) -> str | None:
        try:
            raw = self._client.get(self._key)
        except RedisError:
            return None
        if raw is None:
            return None
        return raw.decode("utf-8", errors="ignore") if isinstance(raw, (bytes, bytearray)) else str(raw)
