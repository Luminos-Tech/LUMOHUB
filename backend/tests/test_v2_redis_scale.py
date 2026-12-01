"""Phase 3.2 Redis scale & multi-worker Pub/Sub tests (real Docker Redis)."""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import os
import secrets
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch

import pytest
import redis

from app.core import security_v2 as sec
from app.core.config import ConfigError, Settings, settings
from app.routes.v2 import _deps
from app.services.v2.redis_state import (
    RedisLeaderLock,
    RedisNonceStore,
    RedisSlidingWindowLimiter,
    RedisTtsJobStore,
    RedisWsTicketStore,
    close_sync_redis,
)
from app.services.v2.ws_manager_v2 import FamilyHubWsManager, V2TtsJobStore
from app.tasks import scheduler

KEY_V = base64.b64encode(bytes(range(1, 33))).decode()
KEY_D = base64.b64encode(bytes(range(101, 133))).decode()
PROXY = "P" * 10 + "xK92mQr7TnB4wLs5VdY1cHe3GfJ0aUo"
TEST_REDIS = os.environ.get("LUMO_V2_TEST_REDIS_URL")


@pytest.fixture
def redis_ctx():
    if not TEST_REDIS:
        pytest.skip("Set LUMO_V2_TEST_REDIS_URL to a reachable Redis server for multi-worker tests")
    client = redis.Redis.from_url(TEST_REDIS, decode_responses=False)
    client.ping()
    prefix = f"lumo:test:{uuid.uuid4().hex[:10]}"
    yield client, prefix
    keys = client.keys(f"{prefix}:*")
    if keys:
        client.delete(*keys)
    close_sync_redis()
    client.close()


class _FakeWs:
    def __init__(self):
        self.sent: list[dict] = []
        self.closed: list[int] = []

    async def send_json(self, data: dict) -> None:
        self.sent.append(data)

    async def close(self, code: int = 1000) -> None:
        self.closed.append(code)


async def _wait_for(predicate, timeout: float = 2.0) -> None:
    deadline = time.monotonic() + timeout
    while not predicate():
        if time.monotonic() >= deadline:
            raise AssertionError("Timed out waiting for Redis Pub/Sub delivery")
        await asyncio.sleep(0.01)


def test_config_requires_redis_for_multi_worker():
    bad = Settings(
        APP_ENV="production",
        CORS_ORIGINS="https://app.example.test",
        VAPID_PUBLIC_KEY="a",
        VAPID_PRIVATE_KEY="b",
        DATABASE_URL="postgresql://lumo_app:x@db/d",
        MIGRATOR_DATABASE_URL="postgresql://lumo_migrator:x@db/d",
        MASTER_VOICE_ENC_KEY=KEY_V,
        MASTER_DEVICE_SECRET_KEY=KEY_D,
        INTERNAL_PROXY_TOKEN=PROXY,
        SECRET_KEY="redis-scale-test-jwt-secret-32bytes",
        ALGORITHM="HS256",
        UVICORN_WORKERS=2,
        REDIS_URL="",
    )
    with pytest.raises(ConfigError, match="REDIS_URL"):
        bad.validate_v2_secrets()
    ok = bad.model_copy(update={"REDIS_URL": "redis://redis:6379/0"})
    ok.validate_v2_secrets()


def test_redis_nonce_store_atomic_and_replaces_in_memory(redis_ctx):
    client, prefix = redis_ctx
    store = RedisNonceStore(client, prefix=prefix)
    secret = b"s" * 32
    nonce = "n0nceABCDEFGHIJKLMNOP"
    ts = int(time.time())
    sig = hmac.new(
        secret,
        "\n".join(("POST", "/api/v2/lumo/telemetry", str(ts), nonce, hashlib.sha256(b"{}").hexdigest())).encode(),
        hashlib.sha256,
    ).hexdigest()
    hdrs = sec.parse_hub_headers({"X-Device-Serial": "LH2-AAA1", "X-Timestamp": str(ts), "X-Nonce": nonce, "X-Signature": sig})
    sec.verify_hub_signature(secret=secret, method="POST", path="/api/v2/lumo/telemetry", headers=hdrs, body=b"{}", now=ts, store=store, boot_floor=0)
    with pytest.raises(sec.HubAuthError, match="HUB_NONCE_REPLAY"):
        sec.verify_hub_signature(secret=secret, method="POST", path="/api/v2/lumo/telemetry", headers=hdrs, body=b"{}", now=ts, store=store, boot_floor=0)

    barrier = threading.Barrier(12)
    race_key = "LH2-RACE:nonce_race"
    with ThreadPoolExecutor(max_workers=12) as pool:
        results = list(pool.map(lambda _: (barrier.wait(timeout=5), store.claim(race_key, ttl_seconds=30))[1], range(12)))
    assert results.count(True) == 1

    with patch.object(settings, "REDIS_URL", TEST_REDIS), patch.object(settings, "REDIS_KEY_PREFIX", prefix):
        selected, floor = _deps.get_nonce_store_for_bind(None)
        assert isinstance(selected, RedisNonceStore) and floor == 0


def test_redis_ws_ticket_single_use_concurrent_and_ttl(redis_ctx):
    client, prefix = redis_ctx
    store = RedisWsTicketStore(client, prefix=prefix)
    ticket = store.issue({"user_id": 42, "sid": "fam-1"}, ttl_seconds=10)
    assert not client.keys(f"{prefix}:*{ticket}*")

    barrier = threading.Barrier(12)

    def attempt(_):
        barrier.wait(timeout=5)
        try:
            return store.consume(ticket)["user_id"]
        except sec.WsTicketError:
            return None

    with ThreadPoolExecutor(max_workers=12) as pool:
        outcomes = [o for o in pool.map(attempt, range(12)) if o is not None]
    assert outcomes == [42]

    exp_ticket = store.issue({"user_id": 99}, ttl_seconds=1)
    time.sleep(1.15)
    with pytest.raises(sec.WsTicketError):
        store.consume(exp_ticket)

    with patch.object(settings, "REDIS_URL", TEST_REDIS), patch.object(settings, "REDIS_KEY_PREFIX", prefix):
        issued = sec.issue_ws_ticket(7, sid="cross-worker")
        claims = sec.consume_ws_ticket_atomic(issued)
        assert claims == {"user_id": 7, "sid": "cross-worker"}


def test_redis_sliding_window_limiter_and_tts_jobs_cross_worker(redis_ctx):
    client, prefix = redis_ctx
    rl = RedisSlidingWindowLimiter(client, prefix=f"{prefix}:rl")
    assert rl.allow("ip:1", 2, 0.25, record=False) is True
    assert rl.count("ip:1", 0.25) == 0
    assert rl.allow("ip:1", 2, 0.25, record=True) is True
    assert rl.allow("ip:1", 2, 0.25, record=True) is True
    assert rl.allow("ip:1", 2, 0.25, record=True) is False
    assert rl.count("ip:1", 0.25) == 2
    time.sleep(0.3)
    assert rl.allow("ip:1", 2, 0.25, record=True) is True
    rl.reset("ip:1")
    assert rl.count("ip:1", 0.25) == 0

    tts_a = V2TtsJobStore(redis_url=TEST_REDIS, key_prefix=prefix, ttl_seconds=30)
    tts_b = RedisTtsJobStore(client, prefix=prefix, ttl_seconds=30)
    pcm = b"\x11\x22" * 100
    job_id = tts_a.put(55, pcm)
    assert tts_b.get(55, job_id) == pcm
    assert tts_b.get(99, job_id) is None


def test_redis_leader_lock_and_scheduler_gating(redis_ctx):
    client, prefix = redis_ctx
    lock_key = f"{prefix}:scheduler:leader"
    w1 = RedisLeaderLock(client, key=lock_key, ttl_seconds=5, owner_id="worker-1")
    w2 = RedisLeaderLock(client, key=lock_key, ttl_seconds=5, owner_id="worker-2")

    assert w1.acquire() is True
    assert w2.acquire() is False
    assert w1.acquire() is True  # renew by owner
    assert w2.release() is False
    assert w1.current_owner() == "worker-1"
    assert w1.release() is True
    assert w2.acquire() is True

    w2.release()
    client.set(lock_key, b"other-pod", ex=15)
    with patch.object(settings, "REDIS_URL", TEST_REDIS), patch.object(settings, "REDIS_KEY_PREFIX", prefix):
        scheduler._LEADER_LOCK_CACHE.clear()
        assert scheduler.acquire_scheduler_leadership() is False
        client.delete(lock_key)
        assert scheduler.acquire_scheduler_leadership() is True
        scheduler.release_scheduler_leadership()


def test_multi_worker_ws_pubsub_cross_worker_delivery(redis_ctx):
    _, prefix = redis_ctx

    async def scenario():
        worker_a = FamilyHubWsManager(redis_url=TEST_REDIS, key_prefix=prefix)
        worker_b = FamilyHubWsManager(redis_url=TEST_REDIS, key_prefix=prefix)
        allowed = {(10, 100)}
        active_sids = {(10, "sid-live")}
        for mgr in (worker_a, worker_b):
            mgr.family_authorizer = lambda uid, hh: (uid, hh) in allowed
            mgr.session_authorizer = lambda uid, sid: (uid, sid) in active_sids

        assert await worker_a.start_pubsub() is True
        assert await worker_b.start_pubsub() is True
        try:
            fam_ws_a = _FakeWs()
            worker_a.connect_family(10, [100], fam_ws_a, sid="sid-live")

            # Broadcast triggered on Worker B reaches Family WS hosted on Worker A
            await worker_b.broadcast_household(100, {"type": "incident.triggered", "incident_id": 77})
            await _wait_for(lambda: len(fam_ws_a.sent) == 1)
            assert fam_ws_a.sent[0]["incident_id"] == 77

            # Hub connected on Worker B can receive command issued on Worker A
            hub_ws_b = _FakeWs()
            await worker_b.connect_hub(501, "LH2-PUBSUB", 100, hub_ws_b)
            assert worker_a.is_hub_connected(501) is True
            assert await worker_a.send_to_hub(501, {"type": "clear_alarm"}) is True
            await _wait_for(lambda: len(hub_ws_b.sent) == 1)
            assert hub_ws_b.sent[0] == {"type": "clear_alarm"}

            # Household update propagates across workers before/after claim
            worker_a.update_hub_household(501, 200)
            await _wait_for(lambda: worker_b._hubs[501].household_id == 200)

            # Reconnecting same Hub on Worker A closes stale Hub WS on Worker B without clearing presence
            hub_ws_a = _FakeWs()
            await worker_a.connect_hub(501, "LH2-PUBSUB", 200, hub_ws_a)
            await _wait_for(lambda: hub_ws_b.closed == [1000] and 501 not in worker_b._hubs)
            assert await worker_b.send_to_hub(501, {"type": "self_test"}) is True
            await _wait_for(lambda: len(hub_ws_a.sent) == 1)

            # Revoking session on Worker B closes live Family WS on Worker A
            worker_b.revoke_family_session(10, "sid-live")
            await _wait_for(lambda: fam_ws_a.closed == [1008])

            assert worker_a.disconnect_hub(501, hub_ws_a) is True
            assert worker_b.is_hub_connected(501) is False
            assert await worker_b.send_to_hub(501, {"type": "ping"}) is False
        finally:
            await worker_a.stop_pubsub()
            await worker_b.stop_pubsub()

    asyncio.run(scenario())
