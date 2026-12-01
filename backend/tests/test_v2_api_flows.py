"""End-to-end integration tests for /api/v2/* and /ws/* (Phase 1.3B)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import io
import json
import os
import secrets
import struct
import time
import uuid
import wave
from contextlib import asynccontextmanager
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.core.config import ConfigError, Settings, settings
from app.core.security_v2 import hash_password
from app.crud.v2 import device as device_crud
from app.db.session import get_db
from app.main import app as main_app
from app.models.user import User
from app.models.v2 import LumoHub
from app.routes.v2 import _deps, devices as devices_route, mount_v2, ws_v2
from app.services.v2.ai_memory import AiMemoryStore

KEY_V = base64.b64encode(bytes(range(1, 33))).decode()
KEY_D = base64.b64encode(bytes(range(101, 133))).decode()
PROXY_TOK = "P" * 10 + "xK92mQr7TnB4wLs5VdY1cHe3GfJ0aUo"


def _make_wav(sample_rate: int = 24000, seconds: float = 1.0) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x01\x00" * int(sample_rate * seconds))
    return buf.getvalue()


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
        patch.object(settings, "SECRET_KEY", "test-jwt-secret-key-32bytes-minimum"),
        patch.object(settings, "ALGORITHM", "HS256"),
        patch.object(ws_v2, "SessionLocal", TestSession),
    ):
        with TestClient(main_app) as client:
            yield client, TestSession
    main_app.dependency_overrides.pop(get_db, None)


def test_strict_mount_fails_fast_without_secrets():
    bad = Settings(
        VAPID_PUBLIC_KEY="a",
        VAPID_PRIVATE_KEY="b",
        APP_ENV="production",
        MASTER_VOICE_ENC_KEY="",
        MASTER_DEVICE_SECRET_KEY="",
        INTERNAL_PROXY_TOKEN="",
    )
    fresh_app = FastAPI()
    with patch("app.routes.v2.settings", bad), pytest.raises(ConfigError):
        mount_v2(fresh_app, force_validate=True)
    assert "/api/v2/time" not in {getattr(r, "path", "") for r in fresh_app.routes}


def test_v2_routes_cover_contracts_fixture():
    data = json.loads((Path(__file__).parent / "fixtures/v2_contracts.json").read_text(encoding="utf-8"))
    route_paths = set(main_app.openapi()["paths"])
    for key in data["rest"]:
        _, path = key.split(" ", 1)
        normalized = path.replace("{id}", "{household_id}")
        candidates = {
            path,
            normalized,
            path.replace("{id}", "{hub_id}"),
            path.replace("{id}", "{session_id}"),
        }
        assert route_paths & candidates, f"Missing route for contract {key}"


def test_ai_memory_isolation_and_ttl():
    clock = [100.0]
    mem = AiMemoryStore(ttl_seconds=60.0, clock=lambda: clock[0])
    mem.append_turn(1, 10, "user", "Con chào mẹ")
    mem.append_turn(2, 10, "user", "Hộ khác")
    assert "Hộ khác" not in mem.format_history(1, 10)
    assert "Con chào mẹ" in mem.format_history(1, 10)
    clock[0] += 61.0
    assert mem.get_history(1, 10) == []


def test_auth_bff_cookie_reuse_and_rate_limit(api_client):
    client, TestSession = api_client
    email = f"owner-{uuid.uuid4().hex[:8]}@example.com"
    r = client.post("/api/v2/auth/register", json={"email": email, "full_name": "Chị Hai", "password": "Password123!", "platform": "web"})
    assert r.status_code == 201
    toks = r.json()
    assert toks["access_token"] and toks["refresh_token"]

    # Bad proxy token -> 403 error envelope
    bad_proxy = client.get("/api/v2/auth/me", headers={"Authorization": f"Bearer {toks['access_token']}", "X-Internal-Proxy-Token": "bad"})
    assert bad_proxy.status_code == 403
    assert bad_proxy.json()["error"]["code"] == "INTERNAL_PROXY_FORBIDDEN"

    # BFF cookie login + refresh rotation + reuse detection
    bff = client.post("/api/v2/auth/login", json={"email": email, "password": "Password123!", "platform": "web"}, headers={"X-Internal-Proxy-Token": PROXY_TOK})
    assert bff.status_code == 200 and bff.json()["refresh_token"] is None
    assert "lumo_access_token" in client.cookies

    with patch.object(settings, "REFRESH_GRACE_SECONDS", 0):
        rot = client.post("/api/v2/auth/refresh", json={"refresh_token": toks["refresh_token"]})
        assert rot.status_code == 200
        reuse = client.post("/api/v2/auth/refresh", json={"refresh_token": toks["refresh_token"]})
        assert reuse.status_code == 401 and reuse.json()["error"]["code"] == "REFRESH_TOKEN_REUSE"
    # Successor is also revoked after reuse
    assert client.post("/api/v2/auth/refresh", json={"refresh_token": rot.json()["refresh_token"]}).status_code == 401

    # 5 failed logins -> 429 RATE_LIMITED
    for _ in range(5):
        assert client.post("/api/v2/auth/login", json={"email": email, "password": "wrong", "platform": "web"}).status_code == 401
    assert client.post("/api/v2/auth/login", json={"email": email, "password": "wrong", "platform": "web"}).status_code == 429

    # Verify sessions list and logout
    me = client.get("/api/v2/auth/me", headers={"X-Internal-Proxy-Token": PROXY_TOK})
    assert me.status_code == 200 and me.json()["email"] == email
    sess = client.get("/api/v2/auth/sessions", headers={"X-Internal-Proxy-Token": PROXY_TOK})
    assert sess.status_code == 200 and len(sess.json()) >= 1
    assert client.post("/api/v2/auth/logout", headers={"X-Internal-Proxy-Token": PROXY_TOK}).status_code == 200
    with TestSession() as db:
        assert db.scalar(select(User).where(User.email == email)).password_hash.startswith("$argon2")


def test_full_household_hub_voice_ws_and_incident_flow(api_client, tmp_path):
    client, TestSession = api_client
    owner_email = f"own-{uuid.uuid4().hex[:8]}@example.com"
    mem_email = f"mem-{uuid.uuid4().hex[:8]}@example.com"
    out_email = f"out-{uuid.uuid4().hex[:8]}@example.com"

    owner_tok = client.post("/api/v2/auth/register", json={"email": owner_email, "full_name": "Anh Hai", "password": "Password123!", "platform": "ios"}).json()["access_token"]
    mem_tok = client.post("/api/v2/auth/register", json={"email": mem_email, "full_name": "Cô Út", "password": "Password123!", "platform": "android"}).json()["access_token"]
    out_tok = client.post("/api/v2/auth/register", json={"email": out_email, "full_name": "Người Lạ", "password": "Password123!", "platform": "web"}).json()["access_token"]
    oh = {"Authorization": f"Bearer {owner_tok}"}
    mh = {"Authorization": f"Bearer {mem_tok}"}
    xh = {"Authorization": f"Bearer {out_tok}"}

    hh = client.post("/api/v2/households", json={"name": "Nhà Ba Mẹ", "timezone": "Asia/Ho_Chi_Minh"}, headers=oh).json()
    hh_id = hh["id"]
    invite = client.post(f"/api/v2/households/{hh_id}/invite", headers=oh).json()["invite_code"]
    assert client.post("/api/v2/households/join", json={"invite_code": invite}, headers=mh).status_code == 200
    assert client.get(f"/api/v2/households/{hh_id}/overview", headers=xh).status_code == 403

    elder = client.post(f"/api/v2/households/{hh_id}/elders", json={"display_name": "Ba", "phone": "0901234567"}, headers=oh).json()

    # Provision Hub in DB
    serial = f"LH2-{uuid.uuid4().hex[:8].upper()}"
    secret = os.urandom(32)
    with TestSession() as db, db.begin():
        hub = device_crud.provision_hub(db, serial_code=serial, secret=secret, claim_pin_hash=hash_password("7X9P2M4Q"))
        hub_id = hub.id

    assert client.post("/api/v2/hubs/claim", json={"household_id": hh_id, "serial_code": serial, "claim_pin": "WRONGPIN"}, headers=oh).status_code == 403
    assert client.post("/api/v2/hubs/claim", json={"household_id": hh_id, "serial_code": serial, "claim_pin": "7X9P2M4Q"}, headers=mh).status_code == 403
    assert client.post("/api/v2/hubs/claim", json={"household_id": hh_id, "serial_code": serial, "claim_pin": "7X9P2M4Q"}, headers=oh).status_code == 200
    assert client.post("/api/v2/hubs/claim", json={"household_id": hh_id, "serial_code": serial, "claim_pin": "7X9P2M4Q"}, headers=oh).status_code == 409

    band = client.post(f"/api/v2/hubs/{hub_id}/bands", json={"slot_index": 1, "ble_mac": f"AA:BB:CC:{uuid.uuid4().hex[:2].upper()}:{uuid.uuid4().hex[:2].upper()}:01"}, headers=oh).json()
    assert client.patch(f"/api/v2/bands/{band['id']}", json={"elder_profile_id": elder["id"], "wear_mode": "chest_pendant"}, headers=oh).status_code == 200

    # Voice upload (encrypted at rest) + 44-byte WAV stream + Hub download
    wav = _make_wav(24000, 16.0)
    up = client.post(
        f"/api/v2/households/{hh_id}/voice-messages",
        data={"slot_key": "greeting", "title": "01. Xin chào"},
        files={"audio": ("hello.wav", wav, "audio/wav")},
        headers=oh,
    )
    assert up.status_code == 200
    vid = up.json()["id"]
    enc_files = list((tmp_path / "voices").rglob("*.enc"))
    assert len(enc_files) == 1 and b"RIFF" not in enc_files[0].read_bytes()

    stream = client.get(f"/api/v2/voice-messages/{vid}/stream", headers=mh)
    assert stream.status_code == 200 and stream.content[:4] == b"RIFF"
    assert client.get(f"/api/v2/voice-messages/{vid}/stream", headers=xh).status_code == 403

    dev_list = client.get("/api/v2/device/voice-messages", headers=_sign(secret, "GET", "/api/v2/device/voice-messages", serial=serial))
    assert dev_list.status_code == 200 and len(dev_list.json()) == 1
    dl_path = f"/api/v2/device/voice-messages/{vid}/audio"
    dev_wav = client.get(dl_path, headers=_sign(secret, "GET", dl_path, serial=serial))
    assert dev_wav.status_code == 200 and dev_wav.content[:4] == b"RIFF"
    assert struct.unpack("<I", dev_wav.content[40:44])[0] == len(dev_wav.content) - 44

    speak_path = f"/api/v2/hubs/{hub_id}/speak-now"
    speak_body = {"mode": "tts", "text": "Ba mẹ ngủ ngon", "override_quiet_hours": True}
    pcm = b"\x02\x00" * 2400
    with (
        patch.object(devices_route, "HOUSEHOLD_TTS_MAX_PER_MIN", 1),
        patch.object(devices_route, "synthesize_pcm", return_value=pcm) as synthesize,
    ):
        spoken = client.post(speak_path, json=speak_body, headers=oh)
        assert spoken.status_code == 200
        tts_path = spoken.json()["audio_path"]
        assert client.get(tts_path).status_code == 401
        downloaded = client.get(tts_path, headers=_sign(secret, "GET", tts_path, serial=serial))
        assert downloaded.status_code == 200
        assert downloaded.headers["cache-control"] == "no-store"
        assert downloaded.content[44:] == pcm
        limited = client.post(speak_path, json=speak_body, headers=mh)
        assert limited.status_code == 429 and limited.json()["error"]["code"] == "RATE_LIMITED"
        synthesize.assert_called_once_with(speak_body["text"], "Kore")
        slot = {"mode": "voice_slot", "voice_message_id": vid, "override_quiet_hours": True}
        assert client.post(speak_path, json=slot, headers=mh).status_code == 200

    # /api/v2/time + HMAC telemetry + replay rejection
    assert "unix_ts" in client.get("/api/v2/time").json()
    tel_body = json.dumps({"rssi_dbm": -58, "battery_pct": 94, "is_charging_ac": True, "mic_muted_hw": False, "bands": [{"slot": 1, "connected": True, "battery_pct": 88, "steps": 500, "activity_min": 12}]}).encode()
    tel_hdrs = _sign(secret, "POST", "/api/v2/lumo/telemetry", tel_body, serial=serial)
    assert client.post("/api/v2/lumo/telemetry", content=tel_body, headers=tel_hdrs).status_code == 200
    assert client.post("/api/v2/lumo/telemetry", content=tel_body, headers=tel_hdrs).status_code == 401  # replay

    # /api/v2/lumo/audio with mocked STT/LLM/TTS
    with patch.object(devices_route, "run_v2_audio_pipeline", return_value=("Chào Lumo", "Con chào bác", b"\x02\x00" * 12000)):
        aud_hdrs = _sign(secret, "POST", "/api/v2/lumo/audio", wav, serial=serial)
        aud_res = client.post("/api/v2/lumo/audio", content=wav, headers=aud_hdrs)
    assert aud_res.status_code == 200 and aud_res.content[:4] == b"RIFF"

    # /ws/family ticket checks (query-string rejected, 1008 on bad ticket, valid ticket receives events)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/family?ticket=forbidden"):
            pass
    with client.websocket_connect("/ws/family") as bad_ws:
        bad_ws.send_json({"type": "auth", "ticket": "invalid-ticket-string-12345"})
        with pytest.raises(WebSocketDisconnect):
            bad_ws.receive_json()

    # /ws/lumo invalid HMAC must NOT mark Hub online
    with TestSession() as db, db.begin():
        db.get(LumoHub, hub_id).is_online = False
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/lumo", headers=_sign(b"x" * 32, "GET", "/ws/lumo", serial=serial)):
            pass
    with TestSession() as db:
        assert db.get(LumoHub, hub_id).is_online is False

    ticket = client.post("/api/v2/auth/ws-ticket", headers=mh).json()["ticket"]
    with client.websocket_connect("/ws/family") as fam_ws:
        fam_ws.send_json({"type": "auth", "ticket": ticket})
        assert fam_ws.receive_json()["type"] == "ready"
        with client.websocket_connect("/ws/lumo", headers=_sign(secret, "GET", "/ws/lumo", serial=serial)) as hub_ws:
            assert hub_ws.receive_json()["type"] == "ready"
            assert hub_ws.receive_json()["type"] == "sync_config"
            assert fam_ws.receive_json()["type"] == "telemetry.updated"

            hub_ws.send_json({"type": "hello", "capabilities": ["audio_16k", "littlefs"]})
            assert hub_ws.receive_json()["type"] == "sync_config"
            assert hub_ws.receive_json()["type"] == "sync_voices"
            manifest_path = "/api/v2/device/voice-messages"
            manifest = client.get(manifest_path, headers=_sign(secret, "GET", manifest_path, serial=serial)).json()
            assert manifest[0]["audio_codec"] == "pcm_16k" and manifest[0]["duration_ms"] == 15000
            adapted = client.get(dl_path, headers=_sign(secret, "GET", dl_path, serial=serial))
            assert adapted.status_code == 200
            assert struct.unpack_from("<I", adapted.content, 24)[0] == 16000
            assert len(adapted.content) == 44 + 15 * 16000 * 2
            assert hashlib.sha256(adapted.content[44:]).hexdigest() == manifest[0]["sha256"]
            assert client.get(f"/api/v2/voice-messages/{vid}/stream", headers=mh).content == stream.content
            hub_ws.send_json({"type": "voice_sync_ack", "voice_message_id": vid, "sha256": manifest[0]["sha256"]})
            assert fam_ws.receive_json()["type"] == "voice.synced"

            hub_ws.send_json({"type": "safety_event", "event_uuid": str(uuid.uuid4()), "occurred_at": int(time.time()), "uptime_offset_ms": 0, "event": "critical_fall", "band_slot": 1, "ai_class": 4, "ai_confidence_pct": 95})
            inc_ev = fam_ws.receive_json()
            assert inc_ev["type"] == "incident.triggered"
            inc_id = inc_ev["incident_id"]

            assert client.post(f"/api/v2/incidents/{inc_id}/claim-check", headers=oh).status_code == 200
            assert fam_ws.receive_json()["type"] == "incident.checking"
            conflict = client.post(f"/api/v2/incidents/{inc_id}/claim-check", headers=mh)
            assert conflict.status_code == 409 and conflict.json()["error"]["code"] == "INCIDENT_ALREADY_CLAIMED"

            assert client.post(f"/api/v2/incidents/{inc_id}/resolve", json={"status": "resolved"}, headers=oh).status_code == 200
            assert hub_ws.receive_json()["type"] == "clear_alarm"
            assert fam_ws.receive_json()["type"] == "incident.resolved"

    ov = client.get(f"/api/v2/households/{hh_id}/overview", headers=oh)
    assert ov.status_code == 200 and ov.json()["hero_state"] in {"SAFE_CHECKED_IN", "HUB_OFFLINE"}
    assert ov.json()["bands"][0]["elder_name"] == "Ba"
    assert client.delete(f"/api/v2/voice-messages/{vid}", headers=oh).status_code == 200
