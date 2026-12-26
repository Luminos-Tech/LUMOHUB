"""Phase 1.6 cross-layer security regression and concurrency tests (PostgreSQL optional)."""
from __future__ import annotations
import asyncio
import base64
import os
import secrets
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from contextlib import ExitStack
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch
from cryptography.exceptions import InvalidTag

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core import security_v2 as sec
from app.core.db_roles import runtime_grants_sql, verify_runtime_role
from app.db.session import get_db
from app.main import app as main_app
from app.models.v2 import SafetyIncident, Household, HouseholdMember
from app.models.user import User
from app.db.init_db import init_db
from app.routes.v2 import _deps, ws_v2
from app.services.v2.ai_memory import AiMemoryStore
from app.services.v2.ws_manager_v2 import FamilyHubWsManager
from app.services.v2.voice_crypto import encrypt_voice, decrypt_voice, stream_voice_wav

KEY_V = base64.b64encode(bytes(range(1, 33))).decode()
KEY_D = base64.b64encode(bytes(range(101, 133))).decode()
PROXY = "P" * 10 + "xK92mQr7TnB4wLs5VdY1cHe3GfJ0aUo"
TEST_DB = os.environ.get("LUMO_V2_TEST_DATABASE_URL")


@pytest.fixture(scope="module")
def pg():
    if not TEST_DB:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to migrated PostgreSQL for API/race tests")
    engine = create_engine(TEST_DB)
    Session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    yield engine, Session
    engine.dispose()


@pytest.fixture
def client(pg, tmp_path):
    _, Session = pg
    _deps.login_fail_limiter._hits.clear()
    _deps.hub_audio_limiter._hits.clear()
    _deps.time_limiter._hits.clear()
    def override_db():
        with Session() as db:
            yield db

    with ExitStack() as stack:
        stack.enter_context(patch.dict(main_app.dependency_overrides, {get_db: override_db}))
        stack.enter_context(patch.object(ws_v2, "SessionLocal", Session))
        for name, value in (
            ("MASTER_VOICE_ENC_KEY", KEY_V), ("MASTER_DEVICE_SECRET_KEY", KEY_D),
            ("INTERNAL_PROXY_TOKEN", PROXY), ("VOICE_STORAGE_DIR", str(tmp_path / "voices")),
            ("SECRET_KEY", "phase-1.6-test-jwt-secret-32-bytes"), ("ALGORITHM", "HS256"),
        ):
            stack.enter_context(patch.object(sec.settings, name, value))
        yield TestClient(main_app), Session


def _user(client, email):
    r = client.post("/api/v2/auth/register", json={"email": email, "full_name": email.split("@")[0],
        "password": "CorrectHorse123!", "platform": "web"})
    assert r.status_code == 201
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def test_household_and_incident_authorization(client):
    c, Session = client
    owner = _user(c, f"owner-{secrets.token_hex(4)}@example.com")
    outsider = _user(c, f"other-{secrets.token_hex(4)}@example.com")
    hh = c.post("/api/v2/households", headers=owner,
                json={"name": "A", "timezone": "Asia/Ho_Chi_Minh"}).json()["id"]
    with Session.begin() as db:
        incident = SafetyIncident(household_id=hh, incident_type="sos_button", severity="critical")
        db.add(incident)
        db.flush()
        iid = incident.id
    try:
        assert c.get(f"/api/v2/households/{hh}/overview", headers=outsider).status_code == 403
        assert c.post(f"/api/v2/incidents/{iid}/claim-check", headers=outsider).status_code == 404
        invite = c.post(f"/api/v2/households/{hh}/invite", headers=owner).json()
        assert c.post("/api/v2/households/join", headers=outsider,
                      json={"invite_code": invite["invite_code"]}).status_code == 200
        assert c.post(f"/api/v2/households/{hh}/invite", headers=outsider).status_code == 403
    finally:
        with Session.begin() as db:
            db.delete(db.get(Household, hh))


def test_incident_claim_race_one_winner(pg):
    from app.crud.v2.incident import IncidentConflict, claim_incident

    _, Session = pg
    with Session.begin() as db:
        hh = Household(name="Claim race fixture")
        users = [User(email=f"race-{secrets.token_hex(8)}@example.com", full_name="Race test",
                      password_hash="unused", role="user", is_active=True) for _ in range(2)]
        db.add_all([hh, *users])
        db.flush()
        hid, uids = hh.id, [user.id for user in users]
        db.add_all([HouseholdMember(household_id=hid, user_id=uid, role=role)
                    for uid, role in zip(uids, ("owner", "member"))])
        incident = SafetyIncident(household_id=hid, incident_type="sos_button", severity="critical")
        db.add(incident)
        db.flush()
        iid = incident.id
    barrier = threading.Barrier(2)

    def claim(uid):
        try:
            with Session.begin() as db:
                barrier.wait(timeout=5)
                claim_incident(db, hid, uid, iid, datetime.now(timezone.utc))
            return True
        except IncidentConflict:
            return False

    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            assert sorted(pool.map(claim, uids)) == [False, True]
    finally:
        with Session.begin() as db:
            db.delete(db.get(Household, hid))
        with Session.begin() as db:
            for uid in uids:
                db.delete(db.get(User, uid))


def test_ws_ticket_replay_race_single_winner():
    store = sec.WsTicketStore()
    ticket = store.issue({"user_id": 1})
    barrier, results = threading.Barrier(12), []
    def consume():
        barrier.wait()
        try: store.consume(ticket); return True
        except sec.WsTicketError: return False
    with ThreadPoolExecutor(max_workers=12) as pool: results = list(pool.map(lambda _: consume(), range(12)))
    assert results.count(True) == 1


def test_ws_first_frame_timeout_and_bad_query_token():
    assert sec.WS_AUTH_TIMEOUT_SECONDS == 10
    assert sec.WS_TICKET_TTL_SECONDS == 30
    class Never:
        async def receive_text(self): await asyncio.sleep(1); return "{}"
    with pytest.raises(sec.WsAuthError) as err:
        asyncio.run(sec.receive_ws_auth_ticket(Never(), timeout=.01))
    assert err.value.code == "WS_AUTH_TIMEOUT"


def test_voice_ciphertext_household_binding_and_no_partial_wav_on_tamper():
    pcm = b"\x01\x00" * 24000
    enc = encrypt_voice(pcm, household_id=7, slot_key="greeting", key=bytes(range(1,33)))
    assert decrypt_voice(enc.ciphertext, encryption_iv=enc.encryption_iv, sha256_hash=enc.sha256_hash,
                         household_id=7, slot_key="greeting", key=bytes(range(1,33))) == pcm
    with pytest.raises(InvalidTag):
        decrypt_voice(enc.ciphertext, encryption_iv=enc.encryption_iv, sha256_hash=enc.sha256_hash,
                      household_id=8, slot_key="greeting", key=bytes(range(1,33)))
    data = bytearray(enc.ciphertext); data[-1] ^= 1
    yielded = []
    with pytest.raises(InvalidTag):
        for part in stream_voice_wav(bytes(data), encryption_iv=enc.encryption_iv, sha256_hash=enc.sha256_hash,
                                     household_id=7, slot_key="greeting", key=bytes(range(1,33))): yielded.append(part)
    assert yielded == []


def test_runtime_security_static_invariants():
    root = Path(__file__).resolve().parents[1]
    main = (root / "app/main.py").read_text(encoding="utf-8")
    init = (root / "app/db/init_db.py").read_text(encoding="utf-8")
    cfg = (root / "app/core/config.py").read_text(encoding="utf-8")
    voices = (root / "app/routes/v2/voice_messages.py").read_text(encoding="utf-8")
    assert '"/audio/"' not in main and "public_audio_endpoint" not in main
    assert "DEV_CREATE_ALL" in init and "verify_runtime_role" in init
    assert "lumohub.luminostech.tech" not in cfg
    assert "uuid4()" in voices
    fw = Path(__file__).resolve().parents[2] / "firmware/lumo-hub/main"
    source = "\n".join(p.read_text(errors="ignore") for p in fw.rglob("*.[ch]"))
    assert "/api/v2/lumo/audio" in source
    assert "/api/v1/lumo/audio" not in source and '"/audio/"' not in source
    ai = (root / "app/services/v2/ai_memory.py").read_text(encoding="utf-8")
    assert "open(" not in ai
    routes = (root / "app/routes/v2").glob("*.py")
    assert all("localStorage" not in p.read_text(encoding="utf-8") for p in routes)


def test_db_role_sql_and_checker_rejects_ddl():
    sql = runtime_grants_sql("lumohub_db")
    assert "SELECT, INSERT, UPDATE, DELETE" in sql and "USAGE, SELECT ON ALL SEQUENCES" in sql
    assert "GRANT ALL" not in sql and "GRANT CREATE" not in sql
    conn = MagicMock()
    clean = dict(correct_role=True, privileged=False, database_ddl=False, schema_ddl=False, object_owner=False, function_ddl=False)
    conn.execute.return_value.mappings.return_value.one.return_value = clean
    verify_runtime_role(conn)
    conn.execute.return_value.mappings.return_value.one.return_value = {**clean, "schema_ddl":True}
    with pytest.raises(PermissionError): verify_runtime_role(conn)


def test_bff_source_has_cookie_origin_proxy_and_device_route_block():
    root = Path(__file__).resolve().parents[2]
    route = (root / "apps/family-web/src/app/api/v2/[...path]/route.ts").read_text(encoding="utf-8")
    auth = (root / "apps/family-web/src/lib/server/bff-auth.ts").read_text(encoding="utf-8")
    guard = (root / "apps/family-web/src/lib/server/security-guard.ts").read_text(encoding="utf-8")
    assert "verifySameOrigin(request)" in route
    assert "x-internal-proxy-token" in auth
    assert "HttpOnly" in auth and "SameSite=Strict" in auth
    assert '"lumo"' in guard and '"device"' in guard
    assert "TRUST_PROXY" in guard and "getReader()" in guard
    assert "localStorage" not in route + auth + guard


def test_firmware_has_no_legacy_v1_audio_path():
    root = Path(__file__).resolve().parents[2]
    paths = list((root / "firmware/lumo-hub/main").rglob("*.c")) + list((root / "firmware/lumo-hub/main").rglob("*.h"))
    text = "\n".join(p.read_text(encoding="utf-8", errors="ignore") for p in paths)
    assert "/api/v2/lumo/audio" in text
    assert "/api/v1/lumo/audio" not in text


@pytest.mark.skipif(not TEST_DB, reason="PostgreSQL runtime-role verification needs LUMO_V2_TEST_DATABASE_URL")
def test_db_role_direct_connection_is_dml_only():
    engine = create_engine(TEST_DB)
    try:
        with engine.connect() as conn: verify_runtime_role(conn, "lumo_app")
    finally: engine.dispose()



def test_ws_drops_subscriptions_after_membership_revocation():
    from unittest.mock import AsyncMock

    manager = FamilyHubWsManager()
    socket = AsyncMock()
    allowed = {(1, 10)}
    manager.family_authorizer = lambda user, household: (user, household) in allowed
    manager.connect_family(1, [10], socket)
    assert asyncio.run(manager.broadcast_household(20, {})) == 0
    assert asyncio.run(manager.broadcast_household(10, {})) == 1
    allowed.clear()
    assert asyncio.run(manager.broadcast_household(10, {})) == 0
    socket.send_json.assert_awaited_once()


def test_ai_history_isolated_by_both_keys_and_expires():
    now = [0.0]
    memory = AiMemoryStore(ttl_seconds=30, clock=lambda: now[0])
    memory.append_turn(1, 2, "user", "private fixture")
    assert memory.get_history(1, 2)
    assert not memory.get_history(2, 2) and not memory.get_history(1, 3)
    now[0] = 31
    assert not memory.get_history(1, 2)


def test_legacy_audio_rejects_anonymous_and_default_boot_does_not_create_tables():
    from fastapi import FastAPI
    from app.routes import lumo as lumo_v1

    assert TestClient(main_app).post("/api/v1/lumo/audio/", files={"audio": ("sample.wav", b"test")}).status_code == 404
    v1_app = FastAPI()
    v1_app.include_router(lumo_v1.router, prefix="/api/v1")
    assert TestClient(v1_app).post("/api/v1/lumo/audio/", files={"audio": ("sample.wav", b"test")}).status_code == 401
    with patch.object(sec.settings, "APP_ENV", "test"), patch.object(sec.settings, "V2_STRICT_SECRETS", False), \
            patch.object(sec.settings, "DEV_CREATE_ALL", False), patch("sqlalchemy.MetaData.create_all") as create:
        init_db()
    create.assert_not_called()
