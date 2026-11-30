"""Integration tests for user profile update and password change (/api/v2/auth/me, /change-password)."""
from __future__ import annotations

import asyncio
import os
import uuid
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.core.config import settings
from app.db.session import get_db
from app.main import app as main_app
from app.models.user import User
from app.models.v2 import SecurityAuditLog
from app.routes.v2 import _deps, ws_v2
from app.services.v2.ws_manager_v2 import ws_manager_v2

TEST_DB = os.environ.get("LUMO_V2_TEST_DATABASE_URL")


@pytest.fixture
def acct_ctx():
    if not TEST_DB:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to a migrated PostgreSQL 16 database")
    engine = create_engine(TEST_DB)
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    _deps.login_fail_limiter._hits.clear()

    def _override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    main_app.dependency_overrides[get_db] = _override_db
    with (
        patch.object(settings, "SECRET_KEY", "acct-test-jwt-secret-32bytes-minimum"),
        patch.object(settings, "ALGORITHM", "HS256"),
        patch.object(ws_v2, "SessionLocal", TestSession),
    ):
        yield TestClient(main_app), TestSession
    main_app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def test_profile_update_and_password_change_revokes_other_sessions(acct_ctx):
    client, TestSession = acct_ctx
    email = f"acct-{uuid.uuid4().hex[:8]}@example.com"
    r1 = client.post(
        "/api/v2/auth/register",
        json={"email": email, "full_name": "Ban Đầu", "password": "OldPassword123!", "platform": "web"},
    )
    assert r1.status_code == 201
    hdr1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    hh = client.post("/api/v2/households", json={"name": "Nhà An", "timezone": "Asia/Ho_Chi_Minh"}, headers=hdr1)
    assert hh.status_code == 201
    hh_id = hh.json()["id"]

    r2 = client.post(
        "/api/v2/auth/login",
        json={"email": email, "password": "OldPassword123!", "platform": "ios", "device_name": "iPhone"},
    )
    assert r2.status_code == 200
    hdr2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}

    assert client.patch("/api/v2/auth/me", json={"full_name": "Tên Mới"}).status_code == 401
    assert client.patch("/api/v2/auth/me", json={"full_name": "   "}, headers=hdr1).status_code == 422

    upd = client.patch("/api/v2/auth/me", json={"full_name": "Lê An", "phone": "0908887776"}, headers=hdr1)
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "Lê An"
    assert upd.json()["phone"] == "0908887776"
    assert client.get("/api/v2/auth/me", headers=hdr1).json()["full_name"] == "Lê An"

    wrong_pw = client.post(
        "/api/v2/auth/change-password",
        json={"current_password": "WrongPassword!", "new_password": "NewPassword123!"},
        headers=hdr1,
    )
    assert wrong_pw.status_code == 401

    ws_ticket2_live = client.post("/api/v2/auth/ws-ticket", headers=hdr2).json()["ticket"]
    ws_ticket2_later = client.post("/api/v2/auth/ws-ticket", headers=hdr2).json()["ticket"]
    with client.websocket_connect("/ws/family") as ws2:
        ws2.send_json({"type": "auth", "ticket": ws_ticket2_live})
        assert ws2.receive_json()["type"] == "ready"

        chg = client.post(
            "/api/v2/auth/change-password",
            json={"current_password": "OldPassword123!", "new_password": "NewPassword123!", "revoke_other_sessions": True},
            headers=hdr1,
        )
        assert chg.status_code == 200
        assert chg.json()["revoked_sessions"] >= 1
        assert asyncio.run(ws_manager_v2.broadcast_household(hh_id, {"type": "incident.triggered"})) == 0

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/family") as ws2_retry:
            ws2_retry.send_json({"type": "auth", "ticket": ws_ticket2_later})
            ws2_retry.receive_json()

    # Current session remains active; other session is revoked; only new password works
    assert client.get("/api/v2/auth/me", headers=hdr1).status_code == 200
    assert client.get("/api/v2/auth/me", headers=hdr2).status_code == 401
    assert client.post("/api/v2/auth/login", json={"email": email, "password": "OldPassword123!", "platform": "web"}).status_code == 401
    assert client.post("/api/v2/auth/login", json={"email": email, "password": "NewPassword123!", "platform": "web"}).status_code == 200

    with TestSession() as db:
        u = db.scalar(select(User).where(User.email == email))
        codes = set(db.scalars(select(SecurityAuditLog.event_code).where(SecurityAuditLog.actor_user_id == u.id)))
        assert {"PROFILE_UPDATED", "PASSWORD_CHANGED"} <= codes
