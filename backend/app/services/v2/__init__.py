"""LUMO Family v2 services (PEP 562 lazy imports to avoid eager v1/DB loading)."""
from __future__ import annotations

import importlib
from typing import Any

_SUBMODULES = frozenset({
    "ai_clients",
    "ai_memory",
    "push_payloads",
    "push_service",
    "redis_state",
    "refresh_grace",
    "tts_jobs",
    "voice_crypto",
    "voice_media",
    "web_push",
    "ws_manager_v2",
    "ws_pubsub",
})

_LAZY_ATTRS: dict[str, str] = {
    "AiMemoryStore": ".ai_memory",
    "ai_memory": ".ai_memory",
    "IncidentAlert": ".push_service",
    "MobilePushService": ".push_service",
    "PushDispatchReport": ".push_service",
    "mobile_push_service": ".push_service",
    "RedisLeaderLock": ".redis_state",
    "RedisNonceStore": ".redis_state",
    "RedisSlidingWindowLimiter": ".redis_state",
    "RedisTtsJobStore": ".redis_state",
    "RedisWsTicketStore": ".redis_state",
    "close_sync_redis": ".redis_state",
    "get_sync_redis": ".redis_state",
    "FamilyHubWsManager": ".ws_manager_v2",
    "V2TtsJobStore": ".ws_manager_v2",
    "v2_tts_jobs": ".ws_manager_v2",
    "ws_manager_v2": ".ws_manager_v2",
}

__all__ = [
    "AiMemoryStore",
    "FamilyHubWsManager",
    "IncidentAlert",
    "MobilePushService",
    "PushDispatchReport",
    "RedisLeaderLock",
    "RedisNonceStore",
    "RedisSlidingWindowLimiter",
    "RedisTtsJobStore",
    "RedisWsTicketStore",
    "V2TtsJobStore",
    "ai_memory",
    "close_sync_redis",
    "get_sync_redis",
    "mobile_push_service",
    "v2_tts_jobs",
    "voice_crypto",
    "ws_manager_v2",
]


def __getattr__(name: str) -> Any:
    if name in _SUBMODULES:
        mod = importlib.import_module(f".{name}", __name__)
        globals()[name] = mod
        return mod
    mod_rel = _LAZY_ATTRS.get(name)
    if mod_rel is not None:
        mod = importlib.import_module(mod_rel, __name__)
        val = getattr(mod, name)
        globals()[name] = val
        return val
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def __dir__() -> list[str]:
    return sorted(set(__all__) | _SUBMODULES)
