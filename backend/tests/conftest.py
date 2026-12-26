"""Shared pytest autouse fixtures isolating in-memory rate limiters across tests."""
from __future__ import annotations

import sys
from pathlib import Path

_BACKEND_ROOT = str(Path(__file__).resolve().parents[1])
if _BACKEND_ROOT not in sys.path:
    sys.path.insert(0, _BACKEND_ROOT)

import pytest

from app.routes.v2 import _deps


def _clear_limiters() -> None:
    for attr in (
        "time_limiter",
        "login_fail_limiter",
        "register_limiter",
        "hub_audio_limiter",
        "speak_now_limiter",
        "voice_upload_limiter",
        "hub_auth_limiter",
        "join_fail_limiter",
        "claim_fail_limiter",
        "org_member_limiter",
        "push_reg_limiter",
        "ws_ticket_limiter",
        "password_change_limiter",
        "org_create_limiter",
        "self_test_limiter",
    ):
        limiter = getattr(_deps, attr, None)
        if limiter is not None:
            limiter._hits.clear()


@pytest.fixture(autouse=True)
def reset_in_memory_rate_limiters():
    _clear_limiters()
    yield
    _clear_limiters()
