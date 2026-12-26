"""Phase 2.1 integration tests: Mobile Push CRUD/FCM/APNs + immediate JWT sid revocation."""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.security import create_access_token, decode_token
from app.core.security_v2 import hash_password
from app.crud.v2 import device as device_crud
from app.crud.v2.push import list_active_household_push_tokens
from app.db.session import get_db
from app.main import app as main_app
from app.models.v2 import ElderProfile, LumoBand, MobilePushToken, SafetyIncident, UserSessionV2
from app.routes.v2 import _deps, ws_v2
from app.services.v2.push_service import IncidentAlert, MobilePushService, mobile_push_service
from app.services.v2.ws_manager_v2 import ws_manager_v2

KEY_V = base64.b64encode(bytes(range(1, 33))).decode()
KEY_D = base64.b64encode(bytes(range(101, 133))).decode()
PROXY_TOK = "P" * 10 + "xK92mQr7TnB4wLs5VdY1cHe3GfJ0aUo"


def _sign(secret: bytes, method: str, path: str, body: bytes = b"", serial: str = "LH2-SIM00001") -> dict[str, str]:
    ts = int(time.time())
    nonce = secrets.token_urlsafe(16)
    canonical = "\n".join((method.upper(), path, str(ts), nonce, hashlib.sha256(body).hexdigest())).encode()
    sig = hmac.new(secret, canonical, hashlib.sha256).hexdigest()
    return {"X-Device-Serial": serial, "X-Timestamp": str(ts), "X-Nonce": nonce, "X-Signature": sig}


@pytest.fixture
def pg_engine():
    url = os.environ.get("LUMO_V2_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to a migrated PostgreSQL database")
    engine = create_engine(url)
    yield engine
    engine.dispose()


@pytest.fixture
def api_client(pg_engine, tmp_path):
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=pg_engine)
    _deps.time_limiter._hits.clear()
    _deps.login_fail_limiter._hits.clear()
    _deps.hub_audio_limiter._hits.clear()

    def _override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    main_app.dependency_overrides[get_db] = _override_db
    @asynccontextmanager
    async def test_lifespan(app):
        yield

    with (
        patch.object(main_app.router, "lifespan_context", test_lifespan),
        patch.object(settings, "MASTER_VOICE_ENC_KEY", KEY_V),
        patch.object(settings, "MASTER_DEVICE_SECRET_KEY", KEY_D),
        patch.object(settings, "INTERNAL_PROXY_TOKEN", PROXY_TOK),
        patch.object(settings, "VOICE_STORAGE_DIR", str(tmp_path / "voices")),
        patch.object(settings, "SECRET_KEY", "phase-2.1-test-jwt-secret-32-bytes"),
        patch.object(settings, "ALGORITHM", "HS256"),
        patch.object(settings, "FCM_PROJECT_ID", "lumo-test-proj"),
        patch.object(settings, "APNS_BUNDLE_ID", "vn.pro.luminostech.family"),
        patch.object(ws_v2, "SessionLocal", TestSession),
    ):
        with TestClient(main_app) as client:
            yield client, TestSession
    main_app.dependency_overrides.pop(get_db, None)


def _register(client: TestClient, full_name: str, platform: str = "ios") -> tuple[str, str, str]:
    email = f"p21-{uuid.uuid4().hex[:8]}@example.com"
    r = client.post(
        "/api/v2/auth/register",
        json={"email": email, "full_name": full_name, "password": "Password123!", "platform": platform},
    )
    assert r.status_code == 201
    data = r.json()
    return email, data["access_token"], data["refresh_token"]


def test_sid_revocation_on_logout_session_delete_and_reuse(api_client):
    client, TestSession = api_client
    email, access_a, refresh_a = _register(client, "Anh Hai", "ios")

    # JWT contains sid matching UserSessionV2.family_id
    claims = decode_token(access_a)
    assert claims and claims.get("sid")
    with TestSession() as db:
        sess = db.scalar(select(UserSessionV2).where(UserSessionV2.user_id == int(claims["sub"])))
        assert sess is not None and str(sess.family_id) == claims["sid"]

    # Legacy/forged JWT missing sid is rejected immediately
    legacy_jwt = create_access_token({"sub": claims["sub"], "role": "user"})
    assert client.get("/api/v2/auth/me", headers={"Authorization": f"Bearer {legacy_jwt}"}).status_code == 401

    # Second concurrent login (Session B on Android)
    login_b = client.post(
        "/api/v2/auth/login",
        json={"email": email, "password": "Password123!", "platform": "android", "device_name": "Pixel"},
    )
    assert login_b.status_code == 200
    access_b = login_b.json()["access_token"]
    assert decode_token(access_b)["sid"] != claims["sid"]

    # Delete Session A via /sessions/{id} -> Session A access token fails IMMEDIATELY, Session B stays 200
    sessions = client.get("/api/v2/auth/sessions", headers={"Authorization": f"Bearer {access_b}"}).json()
    session_a_id = next(s["id"] for s in sessions if s["platform"] == "ios")
    assert client.delete(f"/api/v2/auth/sessions/{session_a_id}", headers={"Authorization": f"Bearer {access_b}"}).status_code == 200

    revoked_resp = client.get("/api/v2/auth/me", headers={"Authorization": f"Bearer {access_a}"})
    assert revoked_resp.status_code == 401 and revoked_resp.json()["error"]["code"] == "SESSION_REVOKED"
    assert client.get("/api/v2/auth/me", headers={"Authorization": f"Bearer {access_b}"}).status_code == 200

    # Bearer logout (without refresh body) immediately revokes Session B's access token
    assert client.post("/api/v2/auth/logout", headers={"Authorization": f"Bearer {access_b}"}).status_code == 200
    assert client.get("/api/v2/auth/me", headers={"Authorization": f"Bearer {access_b}"}).json()["error"]["code"] == "SESSION_REVOKED"

    # Refresh token reuse on Session C revokes rotated access tokens immediately
    login_c = client.post("/api/v2/auth/login", json={"email": email, "password": "Password123!", "platform": "web"}).json()
    with patch.object(settings, "REFRESH_GRACE_SECONDS", 0):
        rot = client.post("/api/v2/auth/refresh", json={"refresh_token": login_c["refresh_token"]})
        assert rot.status_code == 200
        rotated_access = rot.json()["access_token"]
        assert client.get("/api/v2/auth/me", headers={"Authorization": f"Bearer {rotated_access}"}).status_code == 200
        reuse = client.post("/api/v2/auth/refresh", json={"refresh_token": login_c["refresh_token"]})
        assert reuse.status_code == 401 and reuse.json()["error"]["code"] == "REFRESH_TOKEN_REUSE"
        assert client.get("/api/v2/auth/me", headers={"Authorization": f"Bearer {rotated_access}"}).status_code == 401

    # BFF cookie login + logout -> replaying captured access cookie with proxy header returns 401 SESSION_REVOKED
    bff = client.post("/api/v2/auth/login", json={"email": email, "password": "Password123!", "platform": "web"}, headers={"X-Internal-Proxy-Token": PROXY_TOK})
    assert bff.status_code == 200 and bff.json()["refresh_token"] is None
    access_cookie_val = client.cookies.get("lumo_access_token")
    assert access_cookie_val
    assert client.post("/api/v2/auth/logout", headers={"X-Internal-Proxy-Token": PROXY_TOK}).status_code == 200
    replay = client.get("/api/v2/auth/me", cookies={"lumo_access_token": access_cookie_val}, headers={"X-Internal-Proxy-Token": PROXY_TOK})
    assert replay.status_code == 401 and replay.json()["error"]["code"] == "SESSION_REVOKED"


def test_push_registration_follows_session_rotation_and_revocation(api_client):
    client, TestSession = api_client
    _, access, refresh = _register(client, "Push session", "android")
    headers = {"Authorization": f"Bearer {access}"}
    household = client.post("/api/v2/households", json={"name": "Push test home"}, headers=headers)
    household_id = household.json()["id"]
    token = f"ExpoPushToken[{uuid.uuid4().hex}]"
    response = client.post("/api/v2/push/register-mobile", json={
        "platform": "android", "push_token": token, "token_provider": "expo",
    }, headers=headers)
    assert response.status_code == 200

    def active_tokens():
        with TestSession() as db:
            return {row.push_token for row in list_active_household_push_tokens(db, household_id)}

    assert active_tokens() == {token}
    rotated = client.post("/api/v2/auth/refresh", json={"refresh_token": refresh})
    assert rotated.status_code == 200
    assert active_tokens() == {token}
    logout = client.post("/api/v2/auth/logout", headers={
        "Authorization": f"Bearer {rotated.json()['access_token']}",
    })
    assert logout.status_code == 200
    assert active_tokens() == set()


def test_mobile_push_registration_and_open_incident_dispatch(api_client):
    client, TestSession = api_client
    _, owner_tok, _ = _register(client, "Anh Hai", "android")
    _, mem_tok, _ = _register(client, "Cô Út", "ios")
    _, out_tok, _ = _register(client, "Người Lạ", "android")
    oh = {"Authorization": f"Bearer {owner_tok}"}
    mh = {"Authorization": f"Bearer {mem_tok}"}
    xh = {"Authorization": f"Bearer {out_tok}"}

    hh_id = client.post("/api/v2/households", json={"name": "Nhà Ba Mẹ 123 Lê Lợi", "timezone": "Asia/Ho_Chi_Minh"}, headers=oh).json()["id"]
    invite = client.post(f"/api/v2/households/{hh_id}/invite", headers=oh).json()["invite_code"]
    assert client.post("/api/v2/households/join", json={"invite_code": invite}, headers=mh).status_code == 200

    # Register Android (FCM), iOS (APNs), and stale/outsider tokens
    fcm_tok = f"fcm-{uuid.uuid4().hex}"
    apns_tok = uuid.uuid4().hex + uuid.uuid4().hex
    out_push = f"fcm-out-{uuid.uuid4().hex}"

    r_fcm = client.post("/api/v2/push/register-mobile", json={"platform": "android", "push_token": fcm_tok, "token_provider": "fcm", "device_name": "Pixel 8"}, headers=oh)
    assert r_fcm.status_code == 200 and r_fcm.json()["is_active"] is True and r_fcm.json()["status"] == "registered"

    r_apns = client.post("/api/v2/push/register-mobile", json={"platform": "ios", "push_token": apns_tok, "token_provider": "apns", "device_name": "iPhone 15"}, headers=mh)
    assert r_apns.status_code == 200 and r_apns.json()["token_provider"] == "apns"

    assert client.post("/api/v2/push/register-mobile", json={"platform": "android", "push_token": out_push, "token_provider": "fcm"}, headers=xh).status_code == 200

    # Mark FCM token inactive -> re-register reactivates atomically; DELETE isolated per user
    with TestSession() as db, db.begin():
        row = db.scalar(select(MobilePushToken).where(MobilePushToken.push_token == fcm_tok))
        row.is_active = False
    r_reactivate = client.post("/api/v2/push/register-mobile", json={"platform": "android", "push_token": fcm_tok, "token_provider": "fcm", "device_name": "Pixel 8 Pro"}, headers=oh)
    assert r_reactivate.status_code == 200 and r_reactivate.json()["is_active"] is True

    # Outsider cannot delete owner's token
    assert client.request("DELETE", "/api/v2/push/register-mobile", json={"push_token": fcm_tok}, headers=xh).status_code == 200
    with TestSession() as db:
        assert db.scalar(select(MobilePushToken).where(MobilePushToken.push_token == fcm_tok)) is not None

    # Provision Hub + dispatch WS safety_event (open) -> verifies FCM lumo_critical & APNs time-sensitive
    serial = f"LH2-{uuid.uuid4().hex[:8].upper()}"
    secret = os.urandom(32)
    with TestSession() as db, db.begin():
        hub_row = device_crud.provision_hub(db, serial_code=serial, secret=secret, claim_pin_hash=hash_password("7X9P2M4Q"))
        hub_id = hub_row.id
    assert client.post("/api/v2/hubs/claim", json={"household_id": hh_id, "serial_code": serial, "claim_pin": "7X9P2M4Q"}, headers=oh).status_code == 200
    with TestSession() as db, db.begin():
        elder = ElderProfile(household_id=hh_id, display_name="Ông Nguyễn Văn Bảo")
        db.add(elder)
        db.flush()
        db.add(LumoBand(hub_id=hub_id, slot_index=1, ble_mac=f"AA:BB:CC:DD:{uuid.uuid4().hex[:2].upper()}:{uuid.uuid4().hex[:2].upper()}", elder_profile_id=elder.id))

    sent_calls: list[tuple[str, dict[str, str], dict]] = []

    async def capture_transport(url: str, headers: dict[str, str], body: dict):
        sent_calls.append((url, headers, body))
        return 200, {"name": "ok"}

    ticket = client.post("/api/v2/auth/ws-ticket", headers=mh).json()["ticket"]
    with patch.object(mobile_push_service, "_transport", capture_transport):
        with client.websocket_connect("/ws/family") as fam_ws:
            fam_ws.send_json({"type": "auth", "ticket": ticket})
            assert fam_ws.receive_json()["type"] == "ready"
            with client.websocket_connect("/ws/lumo", headers=_sign(secret, "GET", "/ws/lumo", serial=serial)) as hub_ws:
                assert hub_ws.receive_json()["type"] == "ready"
                assert hub_ws.receive_json()["type"] == "sync_config"
                assert fam_ws.receive_json()["type"] == "telemetry.updated"

                hub_ws.send_json({"type": "safety_event", "event_uuid": str(uuid.uuid4()), "occurred_at": int(time.time()), "uptime_offset_ms": 0, "event": "critical_fall", "band_slot": 1, "ai_class": 4, "ai_confidence_pct": 97})
                ev = fam_ws.receive_json()
                assert ev["type"] == "incident.triggered" and ev["status"] == "open"
                hub_ws.send_json({"type": "ping"})
                assert hub_ws.receive_json()["type"] == "pong"

    assert len(sent_calls) == 2  # Never sent to outsider out_push
    fcm_call = next(c for c in sent_calls if "fcm.googleapis.com" in c[0])
    assert fcm_call[2]["message"]["token"] == fcm_tok
    assert fcm_call[2]["message"]["android"]["priority"] == "HIGH"
    assert fcm_call[2]["message"]["android"]["notification"]["channel_id"] == "lumo_critical"
    assert fcm_call[2]["message"]["android"]["notification"]["visibility"] == "PRIVATE"
    assert fcm_call[2]["message"]["data"]["status"] == "open"

    apns_call = next(c for c in sent_calls if "push.apple.com" in c[0])
    for body_blob in (json.dumps(fcm_call[2], ensure_ascii=False), json.dumps(apns_call[2], ensure_ascii=False)):
        assert "Ông Nguyễn Văn Bảo" not in body_blob and "Nhà Ba Mẹ 123 Lê Lợi" not in body_blob
    assert apns_tok in apns_call[0]
    assert apns_call[1]["apns-push-type"] == "alert" and apns_call[1]["apns-priority"] == "10"
    assert apns_call[2]["aps"]["interruption-level"] == "time-sensitive"

    # Non-open incident must be skipped cleanly; permanent FCM/APNs errors deactivate ONLY invalid tokens
    with TestSession() as db:
        inc = db.scalar(select(SafetyIncident).where(SafetyIncident.household_id == hh_id))
        open_alert = IncidentAlert.from_incident(db, inc)
    closed_alert = IncidentAlert(**{**open_alert.__dict__, "status": "checking"})
    assert asyncio.run(mobile_push_service.notify_open_incident(TestSession, closed_alert, transport=capture_transport)).skipped is True

    async def fail_fcm_only(url: str, _hdrs: dict[str, str], _body: dict):
        if "fcm.googleapis.com" in url:
            return 404, {"error": {"status": "NOT_FOUND", "details": [{"errorCode": "UNREGISTERED"}]}}
        return 200, {}

    report = asyncio.run(MobilePushService().notify_open_incident(TestSession, open_alert, transport=fail_fcm_only))
    assert report.attempted == 2 and report.delivered == 1 and report.failed == 1 and len(report.deactivated_token_ids) == 1
    with TestSession() as db:
        assert db.scalar(select(MobilePushToken).where(MobilePushToken.push_token == fcm_tok)).is_active is False
        assert db.scalar(select(MobilePushToken).where(MobilePushToken.push_token == apns_tok)).is_active is True

    # APNs 410 BadDeviceToken & Expo DeviceNotRegistered also deactivate automatically
    expo_tok = f"ExponentPushToken[{uuid.uuid4().hex[:8]}]"
    assert client.post("/api/v2/push/register-mobile", json={"platform": "android", "push_token": expo_tok, "token_provider": "expo"}, headers=oh).status_code == 200

    async def fail_apns_and_expo(url: str, _hdrs: dict[str, str], _body: dict):
        if "push.apple.com" in url:
            return 410, {"reason": "BadDeviceToken"}
        return 200, {"data": [{"status": "error", "details": {"error": "DeviceNotRegistered"}}]}

    rep2 = asyncio.run(MobilePushService().notify_open_incident(TestSession, open_alert, transport=fail_apns_and_expo))
    assert rep2.attempted == 2 and rep2.failed == 2 and len(rep2.deactivated_token_ids) == 2
    with TestSession() as db:
        assert db.scalar(select(MobilePushToken).where(MobilePushToken.push_token == apns_tok)).is_active is False
        assert db.scalar(select(MobilePushToken).where(MobilePushToken.push_token == expo_tok)).is_active is False

    assert client.request("DELETE", "/api/v2/push/register-mobile", json={"push_token": fcm_tok}, headers=oh).json()["status"] == "deleted"
    assert client.request("DELETE", "/api/v2/push/mobile-token", json={"push_token": apns_tok}, headers=mh).json()["status"] == "deleted"
    assert client.request("DELETE", "/api/v2/push/register-mobile", json={"push_token": expo_tok}, headers=oh).json()["status"] == "deleted"


def test_ws_family_revoked_sid_blocks_broadcast_and_connect(api_client):
    from starlette.websockets import WebSocketDisconnect

    client, _ = api_client
    _, access, _ = _register(client, "WS Revoke", "android")
    hdr = {"Authorization": f"Bearer {access}"}
    hh_id = client.post("/api/v2/households", json={"name": "Gia đình WS", "timezone": "Asia/Ho_Chi_Minh"}, headers=hdr).json()["id"]
    t1 = client.post("/api/v2/auth/ws-ticket", headers=hdr).json()["ticket"]
    t2 = client.post("/api/v2/auth/ws-ticket", headers=hdr).json()["ticket"]

    with client.websocket_connect("/ws/family") as fam_ws:
        fam_ws.send_json({"type": "auth", "ticket": t1})
        assert fam_ws.receive_json()["type"] == "ready"
        assert client.post("/api/v2/auth/logout", headers=hdr).status_code == 200
        assert asyncio.run(ws_manager_v2.broadcast_household(hh_id, {"type": "incident.triggered"})) == 0

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/family") as fam_ws2:
            fam_ws2.send_json({"type": "auth", "ticket": t2})
            fam_ws2.receive_json()
