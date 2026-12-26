"""Regression tests for security & contract hardening across Phase 1-4 fixes."""
from __future__ import annotations

import base64
import importlib.util
import io
import json
import os
import sys
import tarfile
import time
import uuid
import warnings
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.core.config import ConfigError, Settings, decode_key32, settings
from app.core.security_v2 import hash_password
from app.crud.v2 import device as device_crud
from app.db.session import get_db
from app.main import app as main_app
from app.models.v2 import ElderProfile, Household, HouseholdMember, LumoBand, LumoHub, Organization, OrganizationMember
from app.models.user import User
from app.routes.v2 import _deps, households as hh_route, schedules_checkins as sc_route, ws_v2
from app.schemas.v2.auth import Register
from app.schemas.v2.household import HouseholdCreate
from app.schemas.v2.organization import OrganizationCreate, OrganizationPatch
from app.schemas.v2.push import MobileTokenRegister

REPO_ROOT = Path(__file__).resolve().parents[2]
TEST_DB = os.environ.get("LUMO_V2_TEST_DATABASE_URL")
KEY_V = base64.b64encode(bytes(range(1, 33))).decode()
KEY_D = base64.b64encode(bytes(range(101, 133))).decode()
PROXY_TOK = "P" * 10 + "xK92mQr7TnB4wLs5VdY1cHe3GfJ0aUo"


def _load_script(name: str):
    path = REPO_ROOT / "scripts" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"hardening_{name}", path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def test_validate_v2_secrets_and_decode_key32_no_deprecation():
    raw = bytes(range(20, 52))
    unpadded = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    with warnings.catch_warnings():
        warnings.simplefilter("error", DeprecationWarning)
        assert decode_key32(unpadded, "K") == raw

    base = dict(
        APP_ENV="production",
        CORS_ORIGINS="https://app.example.test",
        V2_STRICT_SECRETS=True,
        DATABASE_URL="postgresql://lumo_app:x@db/d",
        MIGRATOR_DATABASE_URL="postgresql://lumo_migrator:x@db/d",
        MASTER_VOICE_ENC_KEY=KEY_V,
        MASTER_DEVICE_SECRET_KEY=KEY_D,
        INTERNAL_PROXY_TOKEN=PROXY_TOK,
        VAPID_PUBLIC_KEY="a",
        VAPID_PRIVATE_KEY="b",
    )
    Settings(SECRET_KEY="Valid-Jwt-Secret-With-High-Entropy-32", ALGORITHM="HS256", **base).validate_v2_secrets()

    assert Settings().V2_STRICT_SECRETS is True
    assert Settings().ENABLE_LEGACY_V1 is False
    for bad_secret, bad_alg in [
        ("short-key", "HS256"),
        ("a" * 40, "HS256"),
        ("Valid-Jwt-Secret-With-High-Entropy-32", "none"),
        ("Valid-Jwt-Secret-With-High-Entropy-32", "RS256"),
    ]:
        cfg = Settings(SECRET_KEY=bad_secret, ALGORITHM=bad_alg, **base)
        with pytest.raises(ConfigError):
            cfg.validate_v2_secrets()

    with pytest.raises(ConfigError):
        Settings(
            SECRET_KEY="Valid-Jwt-Secret-With-High-Entropy-32",
            ALGORITHM="HS256",
            ENABLE_LEGACY_V1=True,
            **base,
        ).validate_v2_secrets()


def test_schema_hardening_timezones_push_and_register():
    with pytest.raises(ValidationError):
        HouseholdCreate(name="Nhà An", timezone="Invalid/Zone")
    with pytest.raises(ValidationError):
        hh_route.HouseholdPatch(timezone="Asia/NotARealCity")
    with pytest.raises(ValidationError):
        OrganizationCreate(name="Tổ chức", slug="org-tz", timezone="Bad/Tz")
    with pytest.raises(ValidationError):
        OrganizationPatch(timezone="Mars/Olympus")

    assert OrganizationCreate(name="Tổ chức", slug="org-tz", timezone="Asia/Ho_Chi_Minh").timezone == "Asia/Ho_Chi_Minh"

    valid_keys = sc_route.WebPushKeys(p256dh="p256-key-value", auth="auth-secret-value")
    for bad_ep in ("http://push.example.com/1", "https://127.0.0.1/1", "https://192.168.1.50/1", "https://localhost/1"):
        with pytest.raises(ValidationError):
            sc_route.WebPushCreate(endpoint=bad_ep, keys=valid_keys)
    assert sc_route.WebPushCreate(endpoint="https://fcm.googleapis.com/fcm/send/abc", keys=valid_keys).endpoint.startswith("https://")

    with pytest.raises(ValidationError):
        MobileTokenRegister(platform="android", push_token="tok/inject?x=1", token_provider="fcm")
    with pytest.raises(ValidationError):
        MobileTokenRegister(platform="ios", push_token="not-64-hex", token_provider="apns")
    assert len(MobileTokenRegister(platform="ios", push_token="ab" * 32, token_provider="apns").push_token) == 64

    with pytest.raises(ValidationError):
        Register(email="u@example.com", full_name="Người dùng", password="short")


def test_backup_verify_rejects_tar_slip_and_symlink(tmp_path):
    backup_pilot = _load_script("backup_pilot")
    for bad_kind in ("traversal", "symlink"):
        bdir = tmp_path / bad_kind
        bdir.mkdir(parents=True, exist_ok=True)
        dump_p = bdir / "db.dump"
        dump_p.write_bytes(b"PGDMP")
        (bdir / "manifest.json").write_text(json.dumps({"ok": True}), encoding="utf-8")
        tar_p = bdir / "voice_data.tar.gz"
        with tarfile.open(tar_p, "w:gz") as tf:
            if bad_kind == "traversal":
                info = tarfile.TarInfo("../escape.wav")
                info.size = 4
                tf.addfile(info, io.BytesIO(b"RIFF"))
            else:
                info = tarfile.TarInfo("link.enc")
                info.type = tarfile.SYMTYPE
                info.linkname = "/etc/passwd"
                tf.addfile(info)
        sums = [
            f"{backup_pilot.sha256_file(dump_p)}  db.dump",
            f"{backup_pilot.sha256_file(tar_p)}  voice_data.tar.gz",
            f"{backup_pilot.sha256_file(bdir / 'manifest.json')}  manifest.json",
        ]
        (bdir / "SHA256SUMS.txt").write_text("\n".join(sums) + "\n", encoding="utf-8")
        with pytest.raises(ValueError):
            backup_pilot.verify_backup_dir(bdir)


def test_voice_ffmpeg_whitelist_and_legacy_push_admin_guard():
    vm_src = (REPO_ROOT / "backend" / "app" / "routes" / "v2" / "voice_messages.py").read_text(encoding="utf-8")
    media_src = (REPO_ROOT / "backend" / "app" / "services" / "v2" / "voice_media.py").read_text(encoding="utf-8")
    assert '"-protocol_whitelist", "pipe"' in media_src
    assert "asyncio.to_thread" in vm_src

    client = TestClient(main_app)
    if not settings.v2_strict:
        assert client.post("/api/v1/push/send", json={"title": "x", "body": "y"}).status_code in {401, 403}
        assert client.get("/api/v1/push/status").status_code in {401, 403}


@pytest.fixture
def pg_ctx():
    if not TEST_DB:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to migrated PostgreSQL 16")
    engine = create_engine(TEST_DB)
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    for lim in (_deps.login_fail_limiter, _deps.join_fail_limiter, _deps.org_member_limiter):
        lim._hits.clear()

    def _override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    main_app.dependency_overrides[get_db] = _override_db
    with (
        patch.object(settings, "MASTER_VOICE_ENC_KEY", KEY_V),
        patch.object(settings, "MASTER_DEVICE_SECRET_KEY", KEY_D),
        patch.object(settings, "INTERNAL_PROXY_TOKEN", PROXY_TOK),
        patch.object(settings, "SECRET_KEY", "hardening-jwt-secret-key-min-32bytes"),
        patch.object(settings, "ALGORITHM", "HS256"),
        patch.object(ws_v2, "SessionLocal", TestSession),
    ):
        yield TestClient(main_app), TestSession
    main_app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def test_checkin_hmac_before_json_and_org_member_and_band_unassign_and_reuse_cookie(pg_ctx):
    client, TestSession = pg_ctx
    r_bad = client.post("/api/v2/checkins", content=b"{invalid-json", headers={"content-type": "application/json"})
    assert r_bad.status_code == 401

    suffix = uuid.uuid4().hex[:8]
    owner_reg = client.post(
        "/api/v2/auth/register",
        json={"email": f"own-{suffix}@example.com", "full_name": "Chủ Hộ", "password": "Password123!", "platform": "web"},
    )
    out_reg = client.post(
        "/api/v2/auth/register",
        json={"email": f"out-{suffix}@example.com", "full_name": "Người Lạ", "password": "Password123!", "platform": "web"},
    )
    assert owner_reg.status_code == 201 and out_reg.status_code == 201
    hdr = {"Authorization": f"Bearer {owner_reg.json()['access_token']}"}
    out_id = client.get("/api/v2/auth/me", headers={"Authorization": f"Bearer {out_reg.json()['access_token']}"}).json()["id"]

    hh = client.post("/api/v2/households", json={"name": "Gia đình Test", "timezone": "Asia/Ho_Chi_Minh"}, headers=hdr).json()
    elder_res = client.post(f"/api/v2/households/{hh['id']}/elders", json={"display_name": "Bà Lan"}, headers=hdr)
    assert elder_res.status_code == 201
    elder = elder_res.json()
    org = client.post(
        "/api/v2/orgs",
        json={"name": f"Cơ sở {suffix}", "slug": f"org-{suffix}", "org_type": "nursing_home", "timezone": "Asia/Ho_Chi_Minh"},
        headers=hdr,
    )
    assert org.status_code == 201
    org_id = org.json()["id"]

    # Adding an unrelated existing user by numeric user_id must fail (404)
    r_outsider = client.post(f"/api/v2/orgs/{org_id}/members", json={"user_id": out_id, "role": "care_staff"}, headers=hdr)
    assert r_outsider.status_code == 404

    with TestSession() as db:
        hub = LumoHub(
            household_id=hh["id"],
            serial_code=f"LH2-H{suffix[:6].upper()}",
            device_secret_enc="enc-placeholder",
            claim_pin_hash="pin-placeholder",
        )
        db.add(hub)
        db.flush()
        band = LumoBand(
            hub_id=hub.id,
            elder_profile_id=elder["id"],
            slot_index=1,
            ble_mac=f"AA:BB:CC:DD:{suffix[:2].upper()}:{suffix[2:4].upper()}",
            wear_mode="wrist_band",
        )
        db.add(band)
        db.commit()
        db.refresh(band)
        band_id = band.id

    r_unassign = client.patch(f"/api/v2/bands/{band_id}", json={"elder_profile_id": None}, headers=hdr)
    assert r_unassign.status_code == 200
    assert r_unassign.json()["elder_profile_id"] is None

    # Refresh token reuse returns 401 and explicitly clears auth cookies
    bff_hdr = {"X-Internal-Proxy-Token": PROXY_TOK, "X-Forwarded-Proto": "https"}
    r_login = client.post(
        "/api/v2/auth/login",
        json={"email": f"own-{suffix}@example.com", "password": "Password123!", "platform": "web"},
        headers=bff_hdr,
    )
    assert r_login.status_code == 200
    tok1 = r_login.cookies.get("lumo_refresh_token")
    assert tok1
    with patch.object(settings, "REFRESH_GRACE_SECONDS", 0):
        r_ref1 = client.post("/api/v2/auth/refresh", json={}, headers=bff_hdr, cookies={"lumo_refresh_token": tok1})
        assert r_ref1.status_code == 200
        r_reuse = client.post("/api/v2/auth/refresh", json={}, headers=bff_hdr, cookies={"lumo_refresh_token": tok1})
        assert r_reuse.status_code == 401
        assert any("lumo_refresh_token=" in sc and "Max-Age=0" in sc for sc in r_reuse.headers.get_list("set-cookie"))


def test_client_ip_resolves_trusted_bff_xff_and_rejects_forged():
    from types import SimpleNamespace

    def _req(host: str, headers: dict[str, str]):
        norm = {k.lower(): v for k, v in headers.items()}
        return SimpleNamespace(client=SimpleNamespace(host=host), headers=norm)

    with patch.object(settings, "INTERNAL_PROXY_TOKEN", PROXY_TOK):
        assert _deps.client_ip(_req("172.18.0.4", {"X-Internal-Proxy-Token": PROXY_TOK, "X-Forwarded-For": "203.0.113.9"})) == "203.0.113.9"
        assert _deps.client_ip(_req("172.18.0.4", {"X-Internal-Proxy-Token": "wrong-token", "X-Forwarded-For": "203.0.113.9"})) == "172.18.0.4"
        assert _deps.client_ip(_req("172.18.0.4", {"X-Forwarded-For": "203.0.113.9"})) == "172.18.0.4"
        assert _deps.client_ip(_req("198.51.100.77", {"X-Internal-Proxy-Token": PROXY_TOK, "X-Forwarded-For": "203.0.113.9"})) == "198.51.100.77"


def test_phase3_refresh_grace_fail_closed_ip_and_tts_ssrf():
    from fastapi import HTTPException
    from app.services.tts.providers import _synthesize_http
    from app.services.v2.refresh_grace import lookup_refresh_grace, store_refresh_grace

    with patch.object(settings, "SECRET_KEY", "grace-secret-min-32-bytes-long-abc"), patch.object(settings, "REFRESH_GRACE_SECONDS", 5):
        tok = f"old-tok-{uuid.uuid4().hex}"
        store_refresh_grace(
            old_token_hash=uuid.uuid4().hex,
            user_id=1,
            family_id=str(uuid.uuid4()),
            successor_token_hash="succ",
            replacement_refresh_token="new-tok",
            platform="web",
            ip_prefix="203.0.113.0",
            ttl_seconds=5,
        )
        store_refresh_grace(
            old_token_hash=sha256_for_test(tok),
            user_id=1,
            family_id=str(uuid.uuid4()),
            successor_token_hash="succ",
            replacement_refresh_token="new-tok",
            platform="web",
            ip_prefix="203.0.113.0",
            ttl_seconds=5,
        )
        assert lookup_refresh_grace(old_token=tok, ip_prefix=None) is None
        assert lookup_refresh_grace(old_token=tok, ip_prefix="203.0.113.0")["refresh_token"] == "new-tok"

    with pytest.raises(HTTPException) as exc:
        _synthesize_http("hello", {"provider": "http", "tts_url": "https://127.0.0.1/tts"})
    assert exc.value.status_code == 503


def sha256_for_test(value: str) -> str:
    import hashlib
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def test_phase3_cross_tenant_uuid_single_hub_push_logout_pw_limit_and_404_oracle(pg_ctx):
    from app.models.push_subscription import PushSubscription

    client, TestSession = pg_ctx
    suffix = uuid.uuid4().hex[:8]
    r1 = client.post("/api/v2/auth/register", json={"email": f"p3a-{suffix}@example.com", "full_name": "P3 A", "password": "Password123!", "platform": "web"})
    r2 = client.post("/api/v2/auth/register", json={"email": f"p3b-{suffix}@example.com", "full_name": "P3 B", "password": "Password123!", "platform": "web"})
    assert r1.status_code == 201 and r2.status_code == 201
    h1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    h2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}

    hh1 = client.post("/api/v2/households", json={"name": "Nhà 1", "timezone": "Asia/Ho_Chi_Minh"}, headers=h1).json()["id"]
    hh2 = client.post("/api/v2/households", json={"name": "Nhà 2", "timezone": "Asia/Ho_Chi_Minh"}, headers=h2).json()["id"]
    el1 = client.post(f"/api/v2/households/{hh1}/elders", json={"display_name": "Cụ A"}, headers=h1).json()["id"]

    s1, s2 = os.urandom(32), os.urandom(32)
    ser1, ser2, ser3 = f"LH2-A{suffix[:5].upper()}", f"LH2-B{suffix[:5].upper()}", f"LH2-C{suffix[:5].upper()}"
    with TestSession() as db, db.begin():
        hub1 = device_crud.provision_hub(db, serial_code=ser1, secret=s1, claim_pin_hash=hash_password("PIN12345"))
        hub1.household_id = hh1
        hub2 = device_crud.provision_hub(db, serial_code=ser2, secret=s2, claim_pin_hash=hash_password("PIN12345"))
        hub2.household_id = hh2
        device_crud.provision_hub(db, serial_code=ser3, secret=os.urandom(32), claim_pin_hash=hash_password("PIN12345"))
        hub1_id = hub1.id

    # L1: outsider sees 404 (not 403) on other household hub/elder
    assert client.patch(f"/api/v2/hubs/{hub1_id}/settings", json={"speaker_volume": 60}, headers=h2).status_code == 404
    assert client.patch(f"/api/v2/elders/{el1}", json={"display_name": "X"}, headers=h2).status_code == 404

    # M4: household cannot claim a second hub
    second_claim = client.post("/api/v2/hubs/claim", json={"household_id": hh1, "serial_code": ser3, "claim_pin": "PIN12345"}, headers=h1)
    assert second_claim.status_code == 409 and second_claim.json()["error"]["code"] == "HOUSEHOLD_ALREADY_HAS_HUB"

    # H1: colliding client_event_uuid in hh2 must NOT drop hh2 incident
    shared_uuid = str(uuid.uuid4())
    for sec, ser in ((s1, ser1), (s2, ser2)):
        ts = str(int(time.time()))
        nonce = uuid.uuid4().hex
        msg = f"GET\n/ws/lumo\n{ts}\n{nonce}\n{sha256_for_test('')}".encode()
        sig = __import__("hmac").new(sec, msg, "sha256").hexdigest()
        with client.websocket_connect("/ws/lumo", headers={"X-Device-Serial": ser, "X-Timestamp": ts, "X-Nonce": nonce, "X-Signature": sig}) as ws:
            assert ws.receive_json()["type"] == "ready" and ws.receive_json()["type"] == "sync_config"
            ws.send_json({"type": "safety_event", "event_uuid": shared_uuid, "occurred_at": int(time.time()), "event": "sos_button"})
            ws.send_json({"type": "ping"})
            assert ws.receive_json()["type"] == "pong"
    assert len(client.get(f"/api/v2/households/{hh2}/incidents", headers=h2).json()) == 1

    # M1: web push subscription cleaned up on logout
    ep = f"https://fcm.googleapis.com/fcm/send/{uuid.uuid4().hex}"
    assert client.post("/api/v2/push/web-subscription", json={"endpoint": ep, "keys": {"p256dh": "k", "auth": "a"}}, headers=h1).status_code == 200
    assert client.post("/api/v2/auth/logout", headers=h1).status_code == 200
    with TestSession() as db:
        assert db.scalar(select(PushSubscription).where(PushSubscription.endpoint == ep)) is None

    # M3: change-password failure rate limit
    for _ in range(5):
        assert client.post("/api/v2/auth/change-password", json={"current_password": "wrong-password", "new_password": "Password456!"}, headers=h2).status_code == 401
    assert client.post("/api/v2/auth/change-password", json={"current_password": "wrong-password", "new_password": "Password456!"}, headers=h2).status_code == 429
