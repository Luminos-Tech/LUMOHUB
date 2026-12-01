"""Audit remediation regression tests covering v1/lumo hardening, Org RBAC/invites, push conflicts & refresh grace."""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import logging
import os
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from redis.exceptions import RedisError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.core.config import settings
from app.core.security import create_access_token
from app.core.security_v2 import hash_password, verify_password_constant_time
from app.crud.v2 import device as device_crud
from app.crud.v2.session_audit import create_session
from app.db.session import get_db
from app.main import app as main_app
from app.models.device import Device
from app.models.push_subscription import PushSubscription
from app.models.user import User
from app.models.v2 import SecurityAuditLog
from app.routes import check_noti, event_buttons, lumo as lumo_v1
from app.routes.v2 import _deps, _ws_lumo_frames, ws_v2
from app.services import deps as v1_deps
from app.services.v2 import web_push
from app.services.v2.push_payloads import IncidentAlert

KEY_V = base64.b64encode(bytes(range(1, 33))).decode()
KEY_D = base64.b64encode(bytes(range(101, 133))).decode()
PROXY_TOK = "P" * 10 + "xK92mQr7TnB4wLs5VdY1cHe3GfJ0aUo"


def _sign(secret: bytes, method: str, path: str, serial: str, body: bytes = b"") -> dict[str, str]:
    ts = str(int(time.time()))
    nonce = uuid.uuid4().hex
    msg = f"{method.upper()}\n{path}\n{ts}\n{nonce}\n{hashlib.sha256(body).hexdigest()}".encode()
    sig = hmac.new(secret, msg, hashlib.sha256).hexdigest()
    return {"X-Device-Serial": serial, "X-Timestamp": ts, "X-Nonce": nonce, "X-Signature": sig}


@pytest.fixture
def pg_engine():
    url = os.environ.get("LUMO_V2_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to migrated PostgreSQL")
    engine = create_engine(url)
    yield engine
    engine.dispose()


@pytest.fixture
def api_client(pg_engine, tmp_path):
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=pg_engine)
    main_app.dependency_overrides[get_db] = lambda: (yield from _db_gen(TestSession))

    @asynccontextmanager
    async def test_lifespan(_app):
        yield

    with (
        patch.object(main_app.router, "lifespan_context", test_lifespan),
        patch.object(settings, "MASTER_VOICE_ENC_KEY", KEY_V),
        patch.object(settings, "MASTER_DEVICE_SECRET_KEY", KEY_D),
        patch.object(settings, "INTERNAL_PROXY_TOKEN", PROXY_TOK),
        patch.object(settings, "VOICE_STORAGE_DIR", str(tmp_path / "voices")),
        patch.object(settings, "SECRET_KEY", "audit-remediation-jwt-secret-32b"),
        patch.object(settings, "ALGORITHM", "HS256"),
        patch.object(ws_v2, "SessionLocal", TestSession),
    ):
        with TestClient(main_app) as client:
            yield client, TestSession
    main_app.dependency_overrides.pop(get_db, None)


def _db_gen(TestSession):
    db = TestSession()
    try:
        yield db
    finally:
        db.close()


def _reg(client: TestClient, name: str, *, email: str | None = None) -> tuple[str, dict[str, str], str]:
    mail = email or f"aud-{uuid.uuid4().hex[:8]}@example.com"
    r = client.post("/api/v2/auth/register", json={"email": mail, "full_name": name, "password": "Password123!", "platform": "web"})
    assert r.status_code == 201
    data = r.json()
    return mail, {"Authorization": f"Bearer {data['access_token']}"}, data["refresh_token"]


def test_v1_removed_ws_stream_lumo_log_and_session_idor(api_client):
    client, TestSession = api_client
    assert not any(getattr(r, "path", "") == "/ws/stream" for r in main_app.routes)
    assert not any(isinstance(h, logging.FileHandler) for h in lumo_v1.lumo_logger.handlers)
    assert lumo_v1.get_lumo_history_string("system.log") == ""

    with patch.object(lumo_v1, "get_gemini_client", side_effect=RuntimeError("boom")):
        app = FastAPI()
        app.include_router(lumo_v1.router, prefix="/api/v1")
        assert TestClient(app).get("/api/v1/lumo/version1?textLumoCallServer=hi").status_code == 401
        assert TestClient(app).get("/api/v1/lumo/version2?textLumoCallServer=hi").status_code == 401
        assert TestClient(app).post("/api/v1/lumo/wakeword/verify").status_code == 401

    _, hdr_a, _ = _reg(client, "V1 Owner")
    _, hdr_b, _ = _reg(client, "V1 Other")
    me_a = client.get("/api/v2/auth/me", headers=hdr_a).json()
    me_b = client.get("/api/v2/auth/me", headers=hdr_b).json()
    dev_code = f"{int(uuid.uuid4().hex[:4], 16) % 9000 + 1000}"

    with TestSession() as db, db.begin():
        u_a = db.get(User, me_a["id"])
        u_b = db.get(User, me_b["id"])
        db.add(Device(user_id=u_a.id, device_id=dev_code, is_active=True))
        sess = create_session(db, user_id=u_a.id, token=uuid.uuid4().hex, platform="web", expires_at=datetime.now(timezone.utc) + timedelta(days=1))
        sess.revoked_at = datetime.now(timezone.utc)
        revoked_jwt = create_access_token({"sub": str(u_a.id), "role": "user", "sid": str(sess.family_id)})
    with TestSession() as db:
        u_b_db = db.get(User, me_b["id"])
        with pytest.raises(HTTPException) as exc:
            v1_deps.get_current_user(token=revoked_jwt, db=db)
        assert exc.value.status_code == 401
        with pytest.raises(HTTPException) as exc2:
            check_noti.get_by_device(int(dev_code), db=db, current_user=u_b_db)
        assert exc2.value.status_code == 403
        with pytest.raises(HTTPException) as exc3:
            event_buttons.device_checkin(dev_code, db=db, current_user=u_b_db)
        assert exc3.value.status_code == 404


def test_org_room_rbac_ws_invite_and_web_push(api_client):
    client, TestSession = api_client
    _, adm_hdr, _ = _reg(client, "Org Admin")
    staff_mail, staff_hdr, _ = _reg(client, "Nurse")
    view_mail, view_hdr, _ = _reg(client, "Viewer")
    out_mail, out_hdr, _ = _reg(client, "Outsider")

    org = client.post("/api/v2/orgs", json={"name": "Care Center", "slug": f"care-{uuid.uuid4().hex[:6]}"}, headers=adm_hdr).json()
    oid = org["id"]
    inv1 = client.post(f"/api/v2/orgs/{oid}/invites", json={"email": staff_mail, "role": "care_staff"}, headers=adm_hdr)
    inv2 = client.post(f"/api/v2/orgs/{oid}/invites", json={"email": view_mail, "role": "viewer"}, headers=adm_hdr)
    assert inv1.status_code == 201 and inv2.status_code == 201
    assert client.post("/api/v2/orgs/join", json={"invite_code": inv1.json()["invite_code"]}, headers=out_hdr).status_code == 403
    assert client.post("/api/v2/orgs/join", json={"invite_code": inv1.json()["invite_code"]}, headers=staff_hdr).status_code == 200
    assert client.post("/api/v2/orgs/join", json={"invite_code": inv2.json()["invite_code"]}, headers=view_hdr).status_code == 200
    assert client.post(f"/api/v2/orgs/{oid}/members", json={"email": out_mail, "role": "care_staff"}, headers=adm_hdr).status_code == 404

    room = client.post(f"/api/v2/orgs/{oid}/households", json={"name": "Phòng 302"}, headers=adm_hdr).json()
    rid = room["id"]
    assert client.post(f"/api/v2/households/{rid}/elders", json={"display_name": "Bà An", "phone": "*101#"}, headers=adm_hdr).status_code == 422
    assert client.get(f"/api/v2/households/{rid}/overview", headers=staff_hdr).status_code == 200
    assert client.get(f"/api/v2/households/{rid}/overview", headers=view_hdr).status_code == 200
    assert client.post(f"/api/v2/households/{rid}/schedules", json={"schedule_type": "medicine", "title": "Thuốc", "time_of_day": "08:00"}, headers=view_hdr).status_code == 403
    assert client.post(f"/api/v2/households/{rid}/schedules", json={"schedule_type": "medicine", "title": "Thuốc", "time_of_day": "08:00"}, headers=staff_hdr).status_code == 201
    assert client.get(f"/api/v2/households/{rid}/voice-messages", headers=adm_hdr).status_code == 403

    secret = os.urandom(32)
    serial = f"LH2-ORG{uuid.uuid4().hex[:4].upper()}"
    with TestSession() as db, db.begin():
        hub = device_crud.provision_hub(db, serial_code=serial, secret=secret, claim_pin_hash=hash_password("7X9P2M4Q"))
        hub.household_id = rid
        hub_id = hub.id
        staff_u = db.scalar(select(User).where(User.email == staff_mail))
        db.add(PushSubscription(user_id=staff_u.id, endpoint=f"https://sg2p.notify.windows.com/w/{uuid.uuid4().hex}", p256dh="k", auth="a", is_active=True))

    assert client.patch(f"/api/v2/hubs/{hub_id}/settings", json={"speaker_volume": 65}, headers=staff_hdr).status_code == 403
    assert client.patch(f"/api/v2/hubs/{hub_id}/settings", json={"speaker_volume": 65}, headers=adm_hdr).status_code == 200
    assert web_push.web_push_endpoint_host("https://api.push.apple.com/3/device/abc") == "api.push.apple.com"

    ticket = client.post("/api/v2/auth/ws-ticket", headers=staff_hdr).json()["ticket"]
    with client.websocket_connect("/ws/family") as fam_ws:
        fam_ws.send_json({"type": "auth", "ticket": ticket})
        assert fam_ws.receive_json()["type"] == "ready"
        with patch.object(web_push, "_BrowserPushSession") as sess_cls, patch.object(web_push, "webpush") as wp_mock, patch.object(settings, "VAPID_PUBLIC_KEY", "pub"), patch.object(settings, "VAPID_PRIVATE_KEY", "priv"):
            sess_cls.return_value.__enter__.return_value = MagicMock()
            with client.websocket_connect("/ws/lumo", headers=_sign(secret, "GET", "/ws/lumo", serial)) as hub_ws:
                assert hub_ws.receive_json()["type"] == "ready" and hub_ws.receive_json()["type"] == "sync_config"
                assert fam_ws.receive_json()["type"] == "telemetry.updated"
                hub_ws.send_json({"type": "safety_event", "event_uuid": str(uuid.uuid4()), "occurred_at": int(time.time()), "event": "sos_button"})
                assert fam_ws.receive_json()["type"] == "incident.triggered"
                hub_ws.send_json({"type": "ping"})
                assert hub_ws.receive_json()["type"] == "pong"
            assert wp_mock.called


def test_rate_limits_fallback_constant_time_and_timestamp_clamp(api_client):
    client, _ = api_client
    bad_redis = MagicMock()
    bad_redis.allow.side_effect = RedisError("redis down")
    bad_redis.count.side_effect = RedisError("redis down")
    bad_redis.reset.side_effect = RedisError("redis down")
    lim = _deps.SlidingWindowLimiter(namespace="test_fb", use_redis=False)
    with patch.object(lim, "_redis_limiter", return_value=bad_redis):
        assert lim.allow("k1", 1, 60.0) is True
        assert lim.allow("k1", 1, 60.0) is False
        assert lim.count("k1", 60.0) == 1
        lim.reset("k1")
        assert lim.count("k1", 60.0) == 0

    ok, _ = verify_password_constant_time("SecretPass123!", None)
    assert ok is False

    run_tag = uuid.uuid4().hex[:6]
    for i in range(10):
        assert client.post("/api/v2/auth/register", json={"email": f"lim-{run_tag}-{i}@example.com", "full_name": "U", "password": "Password123!", "platform": "web"}).status_code == 201
    assert client.post("/api/v2/auth/register", json={"email": f"lim-{run_tag}-10@example.com", "full_name": "U", "password": "Password123!", "platform": "web"}).status_code == 429

    now = datetime.now(timezone.utc)
    assert _ws_lumo_frames._event_occurred_at(0, 999_999_999_999, now) >= now - timedelta(days=366)
    assert _ws_lumo_frames._event_occurred_at(9_999_999_999, 0, now) <= now + timedelta(minutes=11)


def test_push_conflicts_member_settings_preauth_and_refresh_grace(api_client):
    client, TestSession = api_client
    _, own_hdr, own_ref = _reg(client, "Owner")
    mem_mail, mem_hdr, _ = _reg(client, "Member")

    hh_id = client.post("/api/v2/households", json={"name": "Gia đình"}, headers=own_hdr).json()["id"]
    code = client.post(f"/api/v2/households/{hh_id}/invite", headers=own_hdr).json()["invite_code"]
    assert client.post("/api/v2/households/join", json={"invite_code": code}, headers=mem_hdr).status_code == 200

    secret = os.urandom(32)
    serial = f"LH2-SET{uuid.uuid4().hex[:4].upper()}"
    with TestSession() as db, db.begin():
        hub = device_crud.provision_hub(db, serial_code=serial, secret=secret, claim_pin_hash=hash_password("7X9P2M4Q"))
        hub.household_id = hh_id
        hub_id = hub.id
    assert client.patch(f"/api/v2/hubs/{hub_id}/settings", json={"speaker_volume": 0}, headers=mem_hdr).status_code == 403
    assert client.patch(f"/api/v2/hubs/{hub_id}/settings", json={"speaker_volume": 75}, headers=own_hdr).status_code == 200

    ptok = f"ExpoPushToken[{uuid.uuid4().hex}]"
    wep = f"https://fcm.googleapis.com/fcm/send/{uuid.uuid4().hex}"
    assert client.post("/api/v2/push/register-mobile", json={"platform": "android", "push_token": ptok, "token_provider": "expo"}, headers=own_hdr).status_code == 200
    assert client.post("/api/v2/push/register-mobile", json={"platform": "android", "push_token": ptok, "token_provider": "expo"}, headers=mem_hdr).status_code == 409
    assert client.post("/api/v2/push/web-subscription", json={"endpoint": wep, "keys": {"p256dh": "k", "auth": "a"}}, headers=own_hdr).status_code == 200
    assert client.post("/api/v2/push/web-subscription", json={"endpoint": wep, "keys": {"p256dh": "k", "auth": "a"}}, headers=mem_hdr).status_code == 409

    with patch.object(settings, "REFRESH_GRACE_SECONDS", 5):
        r1 = client.post("/api/v2/auth/refresh", json={"refresh_token": own_ref})
        r2 = client.post("/api/v2/auth/refresh", json={"refresh_token": own_ref})
        assert r1.status_code == 200 and r2.status_code == 200
        assert r1.json()["refresh_token"] == r2.json()["refresh_token"]
        assert client.post("/api/v2/auth/logout", headers={"Authorization": f"Bearer {r1.json()['access_token']}"}).status_code == 200
        assert client.post("/api/v2/auth/refresh", json={"refresh_token": own_ref}).status_code == 401

    _deps.hub_auth_limiter._hits.clear()
    for _ in range(32):
        try:
            with client.websocket_connect("/ws/lumo", headers={"X-Device-Serial": serial, "X-Timestamp": str(int(time.time())), "X-Nonce": uuid.uuid4().hex, "X-Signature": "0" * 64}):
                pass
        except WebSocketDisconnect:
            pass
    with TestSession() as db:
        audits = db.scalars(select(SecurityAuditLog).where(SecurityAuditLog.hub_id == hub_id, SecurityAuditLog.event_code == "HUB_WS_AUTH_FAILED")).all()
        assert len(audits) <= 30
