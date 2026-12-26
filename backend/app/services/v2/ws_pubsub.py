"""Async/sync Redis Pub/Sub and hub presence bridge for multi-worker WS scaling."""
from __future__ import annotations

import asyncio
import json
import logging
import os
import secrets
from contextlib import suppress
from typing import Any, Awaitable, Callable

import redis.asyncio as aioredis
from redis.exceptions import RedisError

from app.core.config import settings
from app.services.v2.redis_state import get_sync_redis

logger = logging.getLogger(__name__)

_HUB_TOUCH_LUA = """
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
end
return 0
"""

_HUB_RELEASE_LUA = """
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
"""


class WsPubSubBridge:
    """Broadcasts WS events and tracks cross-worker Hub socket ownership in Redis."""

    def __init__(self, *, redis_url: str | None = None, key_prefix: str | None = None):
        self._explicit_url = redis_url
        self._explicit_prefix = key_prefix
        self.worker_id = f"{os.getpid()}:{secrets.token_hex(6)}"
        self._async_pub: aioredis.Redis | None = None
        self._async_sub: aioredis.Redis | None = None
        self._pubsub: Any = None
        self._task: asyncio.Task[None] | None = None

    @property
    def redis_url(self) -> str:
        raw = self._explicit_url if self._explicit_url is not None else settings.REDIS_URL
        return (raw or "").strip()

    @property
    def key_prefix(self) -> str:
        raw = self._explicit_prefix if self._explicit_prefix is not None else settings.REDIS_KEY_PREFIX
        return (raw or "lumo:v2").strip().rstrip(":")

    @property
    def channel(self) -> str:
        return f"{self.key_prefix}:ws:events"

    def _hub_owner_key(self, hub_id: int) -> str:
        return f"{self.key_prefix}:ws:hub_owner:{hub_id}"

    @property
    def is_running(self) -> bool:
        return self._task is not None and not self._task.done()

    async def start(self, handler: Callable[[dict[str, Any]], Awaitable[None]]) -> bool:
        url = self.redis_url
        if not url:
            return False
        if self.is_running:
            return True
        self._async_pub = aioredis.from_url(
            url, decode_responses=False, socket_connect_timeout=2.0, socket_timeout=2.0, health_check_interval=30
        )
        self._async_sub = aioredis.from_url(
            url, decode_responses=False, socket_connect_timeout=2.0, socket_timeout=None, health_check_interval=30
        )
        self._pubsub = self._async_sub.pubsub()
        await self._pubsub.subscribe(self.channel)

        async def _reader() -> None:
            backoff = 0.5
            while True:
                try:
                    if self._pubsub is None:
                        self._async_sub = aioredis.from_url(
                            url, decode_responses=False, socket_connect_timeout=2.0, socket_timeout=None, health_check_interval=30
                        )
                        self._pubsub = self._async_sub.pubsub()
                        await self._pubsub.subscribe(self.channel)
                    backoff = 0.5
                    async for msg in self._pubsub.listen():
                        if not isinstance(msg, dict) or msg.get("type") != "message":
                            continue
                        raw = msg.get("data")
                        if not raw:
                            continue
                        try:
                            text = raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else str(raw)
                            data = json.loads(text)
                        except (ValueError, TypeError):
                            continue
                        if not isinstance(data, dict) or data.get("origin") == self.worker_id:
                            continue
                        try:
                            await handler(data)
                        except asyncio.CancelledError:
                            raise
                        except Exception as exc:
                            logger.warning("WS Pub/Sub handler error: %s", exc)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    logger.warning("WS Pub/Sub listener reconnecting after error: %s", exc)
                    if self._pubsub is not None:
                        with suppress(Exception):
                            await self._pubsub.aclose()
                        self._pubsub = None
                    if self._async_sub is not None:
                        with suppress(Exception):
                            await self._async_sub.aclose()
                        self._async_sub = None
                    await asyncio.sleep(backoff)
                    backoff = min(5.0, backoff * 2)

        self._task = asyncio.create_task(_reader())
        return True

    async def stop(self) -> None:
        task, self._task = self._task, None
        if task is not None:
            task.cancel()
            with suppress(asyncio.CancelledError, Exception):
                await task
        if self._pubsub is not None:
            with suppress(Exception):
                await self._pubsub.unsubscribe(self.channel)
            with suppress(Exception):
                await self._pubsub.aclose()
            self._pubsub = None
        for client in (self._async_sub, self._async_pub):
            if client is not None:
                with suppress(Exception):
                    await client.aclose()
        self._async_sub = None
        self._async_pub = None

    async def publish_async(self, event: dict[str, Any]) -> bool:
        if not self.redis_url:
            return False
        payload = json.dumps({**event, "origin": self.worker_id}, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        if self._async_pub is not None:
            try:
                await self._async_pub.publish(self.channel, payload)
                return True
            except Exception as exc:
                logger.warning("WS Pub/Sub publish_async failed: %s", exc)
                return False
        return self.publish_sync(event)

    def publish_sync(self, event: dict[str, Any]) -> bool:
        client = get_sync_redis(self.redis_url)
        if client is None:
            return False
        payload = json.dumps({**event, "origin": self.worker_id}, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        try:
            client.publish(self.channel, payload)
            return True
        except RedisError as exc:
            logger.warning("WS Pub/Sub publish_sync failed: %s", exc)
            return False

    async def claim_hub_owner(self, hub_id: int, ttl_seconds: int = 90) -> None:
        key = self._hub_owner_key(hub_id)
        if self._async_pub is not None:
            try:
                await self._async_pub.set(key, self.worker_id.encode("utf-8"), ex=ttl_seconds)
            except Exception as exc:
                logger.warning("WS Pub/Sub claim_hub_owner failed for hub %s: %s", hub_id, exc)
            return
        client = get_sync_redis(self.redis_url)
        if client is not None:
            try:
                client.set(key, self.worker_id.encode("utf-8"), ex=ttl_seconds)
            except RedisError as exc:
                logger.warning("WS Pub/Sub claim_hub_owner sync failed for hub %s: %s", hub_id, exc)

    async def touch_hub_owner(self, hub_id: int, ttl_seconds: int = 90) -> None:
        key = self._hub_owner_key(hub_id)
        if self._async_pub is not None:
            try:
                await self._async_pub.eval(_HUB_TOUCH_LUA, 1, key, self.worker_id, str(ttl_seconds))
            except Exception as exc:
                logger.warning("WS Pub/Sub touch_hub_owner failed for hub %s: %s", hub_id, exc)
            return
        client = get_sync_redis(self.redis_url)
        if client is not None:
            try:
                client.eval(_HUB_TOUCH_LUA, 1, key, self.worker_id, str(ttl_seconds))
            except RedisError as exc:
                logger.warning("WS Pub/Sub touch_hub_owner sync failed for hub %s: %s", hub_id, exc)

    def release_hub_owner_sync(self, hub_id: int) -> None:
        client = get_sync_redis(self.redis_url)
        if client is None:
            return
        try:
            client.eval(_HUB_RELEASE_LUA, 1, self._hub_owner_key(hub_id), self.worker_id)
        except RedisError as exc:
            logger.warning("WS Pub/Sub release_hub_owner_sync failed for hub %s: %s", hub_id, exc)

    async def has_hub_owner(self, hub_id: int) -> bool:
        key = self._hub_owner_key(hub_id)
        if self._async_pub is not None:
            try:
                return bool(await self._async_pub.exists(key))
            except Exception as exc:
                logger.warning("WS Pub/Sub has_hub_owner failed for hub %s: %s", hub_id, exc)
                return False
        return self.has_hub_owner_sync(hub_id)

    def has_hub_owner_sync(self, hub_id: int) -> bool:
        client = get_sync_redis(self.redis_url)
        if client is None:
            return False
        try:
            return bool(client.exists(self._hub_owner_key(hub_id)))
        except RedisError as exc:
            logger.warning("WS Pub/Sub has_hub_owner_sync failed for hub %s: %s", hub_id, exc)
            return False
