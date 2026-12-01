"""Phase 4.1 tests: Admin API v2, OTA dispatch, band_discovered owner-only WS, VAPID key & v1->v2 migration."""
from __future__ import annotations

import asyncio, base64, hashlib, hmac, importlib.util, io, os, secrets, sys, time, uuid, wave
from contextlib import asynccontextmanager
from pathlib import Path
from unittest.mock import patch

import pytest, redis
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.core.config import settings
from app.core.security_v2 import decrypt_device_secret, hash_password
from app.crud.v2 import device as device_crud
from app.db.session import get_db
from app.main import app as main_app
from app.models.device import Device
from app.models.user import User
from app.models.v2 import ElderProfile, HouseholdMember, LumoBand, LumoHub, SafetyIncident, SecurityAuditLog, UserSessionV2
from app.routes.v2 import _deps, ws_v2
from app.services.v2.ai_memory import ai_memory
from app.services.v2.ws_manager_v2 import FamilyHubWsManager

KEY_V = base64.b64encode(bytes(range(1, 33))).decode()
KEY_D = base64.b64encode(bytes(range(101, 133))).decode()
PROXY_TOK = "P" * 10 + "xK92mQr7TnB4wLs5VdY1cHe3GfJ0aUo"
TEST_DB = os.environ.get("LUMO_V2_TEST_DATABASE_URL")
TEST_REDIS = os.environ.get("LUMO_V2_TEST_REDIS_URL")


def _load_migrate_script():
    path = Path(__file__).resolve().parents[1] / "scripts" / "migrate_v1_to_v2.py"
    spec = importlib.util.spec_from_file_location("migrate_v1_to_v2", path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def _make_wav() -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(24000); wf.writeframes(b"\x01\x00" * 12000)
    return buf.getvalue()


def _sign(secret: bytes, method: str, path: str, serial: str) -> dict[str, str]:
    ts, nonce = int(time.time()), secrets.token_urlsafe(16)
    canonical = "\n".join((method.upper(), path, str(ts), nonce, hashlib.sha256(b"").hexdigest())).encode()
    return {"X-Device-Serial": serial, "X-Timestamp": str(ts), "X-Nonce": nonce, "X-Signature": hmac.new(secret, canonical, hashlib.sha256).hexdigest()}


class _FakeWs:
    def __init__(self):
        self.sent: list[dict] = []
        self.closed: list[int] = []

    async def send_json(self, data: dict) -> None:
        self.sent.append(data)

    async def close(self, code: int = 1000) -> None:
        self.closed.append(code)


@pytest.fixture
def pg_ctx(tmp_path):
    if not TEST_DB:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to a migrated PostgreSQL 16 database")
    engine = create_engine(TEST_DB)
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    _deps.time_limiter._hits.clear(); _deps.login_fail_limiter._hits.clear(); _deps.hub_audio_limiter._hits.clear()
    def _override_db():
        db = TestSession()
        try: yield db
        finally: db.close()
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
        patch.object(settings, "SECRET_KEY", "phase4-test-jwt-secret-32bytes-min"),
        patch.object(settings, "ALGORITHM", "HS256"),
        patch.object(ws_v2, "SessionLocal", TestSession),
    ):
        with TestClient(main_app) as client:
            yield client, TestSession, engine
    main_app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def _reg(client: TestClient, prefix: str, name: str = "User") -> tuple[str, dict[str, str]]:
    email = f"{prefix}-{uuid.uuid4().hex[:8]}@example.com"
    r = client.post("/api/v2/auth/register", json={"email": email, "full_name": name, "password": "Password123!", "platform": "web"})
    assert r.status_code == 201
    return email, {"Authorization": f"Bearer {r.json()['access_token']}"}


def _claim_new_hub(client: TestClient, TestSession, hdr: dict[str, str], hh_id: int, prefix: str) -> tuple[int, str, bytes]:
    serial = f"{prefix}-{uuid.uuid4().hex[:5].upper()}"
    secret = os.urandom(32)
    with TestSession() as db, db.begin():
        hub = device_crud.provision_hub(db, serial_code=serial, secret=secret, claim_pin_hash=hash_password("7X9P2M4Q"))
        hub_id = hub.id
    assert client.post("/api/v2/hubs/claim", json={"household_id": hh_id, "serial_code": serial, "claim_pin": "7X9P2M4Q"}, headers=hdr).status_code == 200
    return hub_id, serial, secret


def test_admin_rbac_privacy_user_lock_unclaim_and_ota(pg_ctx):
    client, TestSession, _ = pg_ctx
    u_mail, u_hdr = _reg(client, "u", "Chủ Hộ")
    a_mail, a_hdr = _reg(client, "adm", "Admin")
    with TestSession() as db, db.begin():
        admin_u = db.scalar(select(User).where(User.email == a_mail))
        target_u = db.scalar(select(User).where(User.email == u_mail))
        admin_u.role = "admin"
        admin_id, target_id = admin_u.id, target_u.id

    assert client.get("/api/v2/admin/overview").status_code == 401
    for m, p, b in (
        ("get", "/api/v2/admin/overview", None), ("get", "/api/v2/admin/users", None),
        ("patch", f"/api/v2/admin/users/{target_id}", {"is_active": False}),
        ("get", "/api/v2/admin/hubs", None), ("post", "/api/v2/admin/hubs/1/unclaim", None),
        ("post", "/api/v2/admin/hubs/1/ota-update", {"url": "https://ota.luminostech.pro.vn/a.bin", "version": "2.2.0", "sha256": "a" * 64}),
    ):
        res = getattr(client, m)(p, headers=u_hdr, json=b) if b else getattr(client, m)(p, headers=u_hdr)
        assert res.status_code == 403 and res.json()["error"]["code"] == "ADMIN_REQUIRED"

    hh_id = client.post("/api/v2/households", json={"name": "Nhà Bác", "timezone": "Asia/Ho_Chi_Minh"}, headers=u_hdr).json()["id"]
    hub_id, serial, secret = _claim_new_hub(client, TestSession, u_hdr, hh_id, "LH2-ADM")
    with TestSession() as db, db.begin():
        db.add(SafetyIncident(household_id=hh_id, hub_id=hub_id, incident_type="sos_button", severity="critical"))
    assert client.post(f"/api/v2/hubs/{hub_id}/bands", json={"slot_index": 1, "ble_mac": f"AA:BB:{uuid.uuid4().hex[:2].upper()}:01:02:03"}, headers=u_hdr).status_code == 201
    voice_up = client.post(f"/api/v2/households/{hh_id}/voice-messages", data={"slot_key": "greeting", "title": "PRIVATE-VOICE-TITLE-999"}, files={"audio": ("v.wav", _make_wav(), "audio/wav")}, headers=u_hdr)
    assert voice_up.status_code == 200
    vid = voice_up.json()["id"]
    assert client.get(f"/api/v2/households/{hh_id}/voice-messages", headers=a_hdr).status_code == 403
    assert client.get(f"/api/v2/voice-messages/{vid}/stream", headers=a_hdr).status_code == 403

    ov = client.get("/api/v2/admin/overview", headers=a_hdr)
    assert ov.status_code == 200 and ov.json()["open_incidents"] >= 1 and "PRIVATE-VOICE-TITLE-999" not in ov.text
    hubs_res = client.get("/api/v2/admin/hubs", headers=a_hdr)
    assert hubs_res.status_code == 200 and "device_secret_enc" not in hubs_res.text and "claim_pin_hash" not in hubs_res.text
    assert any(h["serial_code"] == serial and len(h["bands"]) == 1 for h in hubs_res.json())

    ai_memory.append_turn(hh_id, hub_id, "user", "Nhắc lịch")
    bad_legacy = "https://" + ".".join(("ota", "luminos" + "tech", "tech")) + "/fw.bin"
    with client.websocket_connect("/ws/lumo", headers=_sign(secret, "GET", "/ws/lumo", serial)) as hub_ws:
        assert hub_ws.receive_json()["type"] == "ready" and hub_ws.receive_json()["type"] == "sync_config"
        hub_ws.send_json({"type": "hello", "fw": "2.1.0"})
        hub_ws.send_json({"type": "ping"})
        assert hub_ws.receive_json()["type"] == "pong"
        assert client.post(f"/api/v2/admin/hubs/{hub_id}/ota-update", json={"url": "http://ota.luminostech.pro.vn/fw.bin", "version": "2.2.0", "sha256": "a" * 64}, headers=a_hdr).status_code == 422
        assert client.post(f"/api/v2/admin/hubs/{hub_id}/ota-update", json={"url": "https://ota.example.com/fw.bin", "version": "2.2.0", "sha256": "a" * 64}, headers=a_hdr).status_code == 422
        assert client.post(f"/api/v2/admin/hubs/{hub_id}/ota-update", json={"url": bad_legacy, "version": "2.2.0", "sha256": "a" * 64}, headers=a_hdr).status_code == 422
        assert client.post(f"/api/v2/admin/hubs/{hub_id}/ota-update", json={"url": "https://ota.luminostech.pro.vn:5000/fw.bin", "version": "2.2.0", "sha256": "a" * 64}, headers=a_hdr).status_code == 422
        assert client.post(f"/api/v2/admin/hubs/{hub_id}/ota-update", json={"url": "https://ota.luminostech.pro.vn/fw.bin", "version": "2.2.0", "sha256": "z" * 64}, headers=a_hdr).status_code == 422
        assert client.post(f"/api/v2/admin/hubs/{hub_id}/ota-update", json={"url": "https://ota.luminostech.pro.vn/fw.bin", "version": "2.1.0", "sha256": "a" * 64}, headers=a_hdr).status_code == 409
        ok_ota = client.post(f"/api/v2/admin/hubs/{hub_id}/ota-update", json={"url": "https://ota.luminostech.pro.vn/fw/2.2.0.bin", "version": "2.2.0", "sha256": "AB" * 32}, headers=a_hdr)
        assert ok_ota.status_code == 200 and ok_ota.json()["sha256"] == "ab" * 32
        assert hub_ws.receive_json() == {"type": "ota_update", "url": "https://ota.luminostech.pro.vn/fw/2.2.0.bin", "version": "2.2.0", "sha256": "ab" * 32}

    assert client.post(f"/api/v2/admin/hubs/{hub_id}/ota-update", json={"url": "https://ota.luminostech.pro.vn/fw/2.2.1.bin", "version": "2.2.1", "sha256": "a" * 64}, headers=a_hdr).status_code == 409
    assert client.post(f"/api/v2/admin/hubs/{hub_id}/unclaim", headers=a_hdr).json()["previous_household_id"] == hh_id
    assert ai_memory.get_history(hh_id, hub_id) == []

    assert client.patch(f"/api/v2/admin/users/{admin_id}", json={"is_active": False}, headers=a_hdr).status_code == 409
    assert client.patch(f"/api/v2/admin/users/{admin_id}", json={"role": "user"}, headers=a_hdr).status_code == 409
    assert any(u["id"] == target_id for u in client.get(f"/api/v2/admin/users?q={u_mail[:6]}", headers=a_hdr).json())
    ws_ticket = client.post("/api/v2/auth/ws-ticket", headers=u_hdr).json()["ticket"]
    with client.websocket_connect("/ws/family") as fam_ws:
        fam_ws.send_json({"type": "auth", "ticket": ws_ticket})
        assert fam_ws.receive_json()["type"] == "ready"
        lock_res = client.patch(f"/api/v2/admin/users/{target_id}", json={"is_active": False}, headers=a_hdr)
        assert lock_res.status_code == 200 and lock_res.json()["is_active"] is False and lock_res.json()["active_sessions"] == 0
        with pytest.raises(WebSocketDisconnect):
            fam_ws.receive_json()
    assert client.get("/api/v2/auth/me", headers=u_hdr).status_code == 401
    with TestSession() as db:
        assert db.scalar(select(UserSessionV2.id).where(UserSessionV2.user_id == target_id, UserSessionV2.revoked_at.is_(None))) is None
        codes = set(db.scalars(select(SecurityAuditLog.event_code).where(SecurityAuditLog.actor_user_id == admin_id)))
        assert {"ADMIN_OTA_DISPATCHED", "ADMIN_HUB_FORCE_UNCLAIMED", "ADMIN_USER_UPDATED"} <= codes


@pytest.mark.parametrize("admin_release", [False, True])
def test_hub_transfer_clears_bands_and_routes_new_alerts(pg_ctx, admin_release):
    client, TestSession, _ = pg_ctx
    _, old_owner = _reg(client, "transfer-old")
    new_email, new_owner = _reg(client, "transfer-new")
    if admin_release:
        with TestSession() as db, db.begin():
            db.scalar(select(User).where(User.email == new_email)).role = "admin"

    def create_household(headers, name):
        response = client.post("/api/v2/households", json={"name": name}, headers=headers)
        assert response.status_code == 201
        return response.json()["id"]

    old_household = create_household(old_owner, "Old home")
    new_household = create_household(new_owner, "New home")
    hub_id, serial, secret = _claim_new_hub(client, TestSession, old_owner, old_household, "LH2-MOVE")
    band_mac = ":".join(f"{byte:02X}" for byte in b"\x02" + os.urandom(5))
    with TestSession() as db, db.begin():
        elder = ElderProfile(household_id=old_household, display_name="Old household private name")
        db.add(elder)
        db.flush()
        db.add(LumoBand(hub_id=hub_id, slot_index=1, ble_mac=band_mac, elder_profile_id=elder.id))

    release_prefix = "/api/v2/admin" if admin_release else "/api/v2"
    release_headers = new_owner if admin_release else old_owner
    with client.websocket_connect("/ws/lumo", headers=_sign(secret, "GET", "/ws/lumo", serial)) as hub_ws:
        assert hub_ws.receive_json()["type"] == "ready"
        assert hub_ws.receive_json()["band_whitelist"][0]["mac"] == band_mac
        assert client.post(f"{release_prefix}/hubs/{hub_id}/unclaim", headers=release_headers).status_code == 200
        assert hub_ws.receive_json()["band_whitelist"] == []
        assert hub_ws.receive_json() == {"type": "sync_voices"}
        voice_path = "/api/v2/device/voice-messages"
        voices = client.get(voice_path, headers=_sign(secret, "GET", voice_path, serial))
        assert voices.status_code == 200 and voices.json() == []
        claim = {"household_id": new_household, "serial_code": serial, "claim_pin": "7X9P2M4Q"}
        assert client.post("/api/v2/hubs/claim", json=claim, headers=new_owner).status_code == 200
        assert hub_ws.receive_json()["band_whitelist"] == []
        assert hub_ws.receive_json() == {"type": "sync_voices"}
        event_id = uuid.uuid4().hex
        hub_ws.send_json({"type": "safety_event", "event": "critical_fall", "band_slot": 1,
                          "event_uuid": event_id, "occurred_at": int(time.time())})
        hub_ws.send_json({"type": "ping"})
        assert hub_ws.receive_json()["type"] == "pong"

    with TestSession() as db:
        assert db.scalar(select(LumoBand).where(LumoBand.hub_id == hub_id)) is None
        incident = db.scalar(select(SafetyIncident).where(SafetyIncident.client_event_uuid == event_id))
        assert incident.household_id == new_household
        assert incident.band_id is None and incident.elder_profile_id is None


def test_band_discovered_ws_bridge_owner_only(pg_ctx):
    client, TestSession, _ = pg_ctx
    _, oh = _reg(client, "own", "Anh Hai"); _, mh = _reg(client, "mem", "Cô Út"); _, xh = _reg(client, "out", "Hàng Xóm")
    hh_id = client.post("/api/v2/households", json={"name": "Nhà Ngoại"}, headers=oh).json()["id"]
    invite = client.post(f"/api/v2/households/{hh_id}/invite", headers=oh).json()["invite_code"]
    assert client.post("/api/v2/households/join", json={"invite_code": invite}, headers=mh).status_code == 200
    client.post("/api/v2/households", json={"name": "Nhà Khác"}, headers=xh)
    _, serial, secret = _claim_new_hub(client, TestSession, oh, hh_id, "LH2-BND")

    t_own, t_mem, t_out = (client.post("/api/v2/auth/ws-ticket", headers=h).json()["ticket"] for h in (oh, mh, xh))
    mac = "AA:BB:CC:DD:EE:42"
    with (
        client.websocket_connect("/ws/family") as ws_own,
        client.websocket_connect("/ws/family") as ws_mem,
        client.websocket_connect("/ws/family") as ws_out,
    ):
        for ws, tick in ((ws_own, t_own), (ws_mem, t_mem), (ws_out, t_out)):
            ws.send_json({"type": "auth", "ticket": tick})
            assert ws.receive_json()["type"] == "ready"
        with client.websocket_connect("/ws/lumo", headers=_sign(secret, "GET", "/ws/lumo", serial)) as hub_ws:
            assert hub_ws.receive_json()["type"] == "ready" and hub_ws.receive_json()["type"] == "sync_config"
            assert ws_own.receive_json()["type"] == "telemetry.updated" and ws_mem.receive_json()["type"] == "telemetry.updated"
            hub_ws.send_json({"type": "band_discovered", "ble_mac": mac, "suggested_slot": 2, "rssi_dbm": -47, "qr_payload": "LUMOBAND:00:00:00:00:00:00"})
            hub_ws.send_json({"type": "band_discovered", "ble_mac": mac.lower(), "suggested_slot": 2, "rssi_dbm": -47, "device_name": "LUMO Band v2", "qr_payload": f"LUMOBAND:{mac}", "event_uuid": str(uuid.uuid4()), "occurred_at": int(time.time()), "uptime_offset_ms": 0})
            hub_ws.send_json({"type": "checkin_event", "event_uuid": str(uuid.uuid4()), "occurred_at": int(time.time()), "uptime_offset_ms": 0, "source": "hub_button"})
            ev_own_1, ev_own_2 = ws_own.receive_json(), ws_own.receive_json()
            assert ev_own_1["type"] == "band.discovered" and ev_own_1["ble_mac"] == mac and ev_own_1["suggested_slot"] == 2
            assert ev_own_2["type"] == "checkin.recorded"
            assert ws_mem.receive_json()["type"] == "checkin.recorded"


def test_redis_pubsub_owner_only_and_user_session_revoke():
    if not TEST_REDIS:
        pytest.skip("Set LUMO_V2_TEST_REDIS_URL to a reachable Redis 7 instance")
    prefix = f"lumo:p4:{uuid.uuid4().hex[:8]}"
    async def _run():
        mgr1, mgr2 = FamilyHubWsManager(redis_url=TEST_REDIS, key_prefix=prefix), FamilyHubWsManager(redis_url=TEST_REDIS, key_prefix=prefix)
        mgr2.family_authorizer = lambda uid, hh: hh == 99 and uid in {10, 11}
        mgr2.owner_authorizer = lambda uid, hh: hh == 99 and uid == 10
        await mgr1.start_pubsub(); await mgr2.start_pubsub()
        ws_own, ws_mem = _FakeWs(), _FakeWs()
        mgr2.connect_family(10, [99], ws_own, sid="s1"); mgr2.connect_family(11, [99], ws_mem, sid="s2")
        try:
            await mgr1.broadcast_household(99, {"type": "band.discovered", "ble_mac": "AA:BB:CC:DD:EE:02"}, owner_only=True)
            await mgr1.broadcast_household(99, {"type": "checkin.recorded"}, owner_only=False)
            for _ in range(100):
                if len(ws_own.sent) >= 2 and len(ws_mem.sent) >= 1: break
                await asyncio.sleep(0.01)
            assert [m["type"] for m in ws_own.sent] == ["band.discovered", "checkin.recorded"]
            assert [m["type"] for m in ws_mem.sent] == ["checkin.recorded"]
            await mgr1.revoke_user_sessions(11)
            for _ in range(100):
                if ws_mem.closed: break
                await asyncio.sleep(0.01)
            assert ws_mem.closed == [1008] and ws_own.closed == []
        finally:
            await mgr1.stop_pubsub(); await mgr2.stop_pubsub()
    asyncio.run(_run())
    r = redis.Redis.from_url(TEST_REDIS, decode_responses=False)
    for k in r.keys(f"{prefix}:*"): r.delete(k)
    r.close()


def test_vapid_public_key_and_v1_to_v2_migration_idempotent(pg_ctx):
    client, TestSession, _ = pg_ctx
    _, hdr = _reg(client, "vap", "Vapid User")
    assert client.get("/api/v2/push/vapid-public-key").status_code == 401
    with patch.object(settings, "VAPID_PUBLIC_KEY", ""), patch.object(settings, "VAPID_PRIVATE_KEY", ""):
        res = client.get("/api/v2/push/vapid-public-key", headers=hdr)
        assert res.status_code == 200 and res.json() == {"public_key": None, "enabled": False}
    with patch.object(settings, "VAPID_PUBLIC_KEY", "BPubTestKey"), patch.object(settings, "VAPID_PRIVATE_KEY", "PrivKey"):
        res = client.get("/api/v2/push/vapid-public-key", headers=hdr)
        assert res.status_code == 200 and res.json() == {"public_key": "BPubTestKey", "enabled": True}

    mig = _load_migrate_script()
    code4, v1_mail = uuid.uuid4().hex[:4].upper(), f"v1mig-{uuid.uuid4().hex[:8]}@example.com"
    with TestSession() as db, db.begin():
        u = User(email=v1_mail, full_name="Con Cả", password_hash="unused", role="user", is_active=True,
                 elderly_count=2, elderly_name="Ông Nội", elderly_phone="0901112222",
                 elderly_name_2="Bà Nội", elderly_phone_2="0903334444", neighbor_name="Bác Tư", neighbor_phone="0909998888", address="123 Lê Lợi")
        db.add(u); db.flush()
        db.add(Device(user_id=u.id, device_id=code4, is_active=True, battery_level=86))
        v1_uid = u.id

    dev_key = bytes(range(101, 133))
    with TestSession() as db:
        dry = mig.migrate_v1_to_v2(db, device_key=dev_key, dry_run=True); db.rollback()
        assert dry["dry_run"] is True and dry["households_created"] >= 1 and dry["elders_created"] >= 2 and dry["hubs_created"] >= 1
        assert db.scalar(select(LumoHub).where(LumoHub.legacy_device_code == code4)) is None
    with patch.dict(os.environ, {"MASTER_DEVICE_SECRET_KEY": KEY_D}):
        assert mig.main(["--database-url", TEST_DB, "--dry-run"]) == 0
        assert mig.main(["--database-url", TEST_DB, "--apply"]) == 0
    with TestSession() as db, db.begin():
        second = mig.migrate_v1_to_v2(db, device_key=dev_key, dry_run=False)
        assert second["households_created"] == 0 and second["elders_created"] == 0 and second["hubs_created"] == 0
        hh_id = db.scalar(select(HouseholdMember.household_id).where(HouseholdMember.user_id == v1_uid, HouseholdMember.role == "owner"))
        assert db.scalar(select(func.count(ElderProfile.id)).where(ElderProfile.household_id == hh_id)) == 2
        hub = db.scalar(select(LumoHub).where(LumoHub.legacy_device_code == code4))
        assert hub is not None and hub.battery_pct == 86 and len(decrypt_device_secret(hub.device_secret_enc, hub.serial_code, key=dev_key)) == 32
