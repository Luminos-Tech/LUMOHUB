"""Phase 3.3 tests: parallel push latency, key rotation, OTA manifest, preflight, and prod invariants."""
from __future__ import annotations

import asyncio
import base64
import importlib.util
import json
import os
import sys
import time
import uuid
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.core.security_v2 import SecretCryptoError, decrypt_device_secret, encrypt_device_secret, hash_password
from app.crud.v2 import device as device_crud
from app.models.v2 import Household, LumoHub, SecurityAuditLog, VoiceMessage
from app.services.v2 import voice_crypto
from app.services.v2.push_payloads import IncidentAlert
from app.services.v2.push_service import MobilePushService
from scripts import rotate_master_keys

REPO_ROOT = Path(__file__).resolve().parents[2]


def _load_root_script(name: str):
    path = REPO_ROOT / "scripts" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"root_{name}", path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


preflight = _load_root_script("pilot_preflight")
ota_tool = _load_root_script("verify_ota_manifest")


def _b64(seed_start: int) -> str:
    return base64.b64encode(bytes(range(seed_start, seed_start + 32))).decode("ascii")


def test_push_dispatch_runs_concurrently_for_low_latency():
    fake_rows = [
        SimpleNamespace(id=i + 1, platform="android", push_token=f"fcm-tok-{i}", token_provider="fcm")
        for i in range(8)
    ]

    class _FakeDb:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def commit(self):
            pass

    async def slow_transport(_url: str, _headers: dict, _payload: dict):
        await asyncio.sleep(0.08)
        return 200, {"name": "ok"}

    alert = IncidentAlert(
        incident_id=77,
        household_id=5,
        incident_type="critical_fall",
        severity="critical",
        status="open",
        occurred_at_iso="2026-11-29T16:00:00+00:00",
    )
    svc = MobilePushService(transport=slow_transport)
    with patch("app.services.v2.push_service.list_active_household_push_tokens", return_value=fake_rows):
        t0 = time.monotonic()
        report = asyncio.run(svc.notify_open_incident(lambda: _FakeDb(), alert))
        elapsed = time.monotonic() - t0

    assert report.attempted == 8 and report.delivered == 8 and report.failed == 0
    assert elapsed < 0.35, f"Expected concurrent push dispatch (<0.35s for 8x80ms), got {elapsed:.3f}s"


def test_rotate_master_keys_voice_and_device_on_pg16(tmp_path):
    url = os.environ.get("LUMO_V2_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to migrated PostgreSQL 16")

    engine = create_engine(url)
    Session = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    old_dev, new_dev = bytes(range(1, 33)), bytes(range(33, 65))
    old_voice, new_voice = bytes(range(65, 97)), bytes(range(97, 129))
    raw_secret = os.urandom(32)
    pcm = (b"\x10\x00" * 8000)

    serial = f"LH2-ROT{uuid.uuid4().hex[:6].upper()}"
    voice_dir = tmp_path / "voices"
    hh_dir = voice_dir / "hh_rot"
    hh_dir.mkdir(parents=True, exist_ok=True)
    hh_id = hub_id = voice_id = None

    try:
        with Session() as db:
            hh = Household(name=f"Rotate HH {uuid.uuid4().hex[:6]}")
            db.add(hh)
            db.flush()
            hh_id = hh.id
            hub = LumoHub(
                household_id=hh_id,
                serial_code=serial,
                device_secret_enc=encrypt_device_secret(raw_secret, serial, key=old_dev),
                claim_pin_hash=hash_password("7X9P2M4Q"),
            )
            db.add(hub)
            enc = voice_crypto.encrypt_voice(
                pcm, household_id=hh_id, slot_key="greeting", audio_codec="pcm_16k", key=old_voice
            )
            enc_file = hh_dir / f"greeting_{uuid.uuid4().hex[:8]}.enc"
            enc_file.write_bytes(enc.ciphertext)
            vm = VoiceMessage(
                household_id=hh_id,
                uploaded_by_user_id=None,
                slot_key="greeting",
                title="Chào ba mẹ",
                storage_path=str(enc_file),
                encryption_iv=enc.encryption_iv,
                audio_codec="pcm_16k",
                duration_ms=enc.duration_ms,
                sha256_hash=enc.sha256_hash,
            )
            db.add(vm)
            db.commit()
            hub_id, voice_id = hub.id, vm.id
            orig_dev_cipher = hub.device_secret_enc
            orig_iv = vm.encryption_iv

        # Dry-run leaves ciphertext untouched
        with Session() as db:
            assert rotate_master_keys.rotate_device_secrets(db, old_dev, new_dev, dry_run=True, hub_ids=[hub_id]) == 1
            assert rotate_master_keys.rotate_voice_messages(
                db, voice_dir, old_voice, new_voice, dry_run=True, voice_ids=[voice_id]
            ) == 1
            db.rollback()
        with Session() as db:
            assert db.get(LumoHub, hub_id).device_secret_enc == orig_dev_cipher
            assert db.get(VoiceMessage, voice_id).encryption_iv == orig_iv

        # Inject a broken second voice path to verify rollback preserves intact files & state
        bad_vm_id = None
        with Session() as db:
            hh2 = Household(name=f"Rollback HH {uuid.uuid4().hex[:6]}")
            db.add(hh2)
            db.flush()
            bad_vm = VoiceMessage(
                household_id=hh2.id, slot_key="health", title="Missing",
                storage_path=str(voice_dir / "hh_missing" / "none.enc"),
                encryption_iv="AAAAAAAAAAAAAAAA", audio_codec="pcm_16k",
                duration_ms=500, sha256_hash="0" * 64,
            )
            db.add(bad_vm)
            db.commit()
            bad_vm_id, hh2_id = bad_vm.id, hh2.id
        with Session() as db:
            with pytest.raises(FileNotFoundError):
                rotate_master_keys.rotate_voice_messages(
                    db, voice_dir, old_voice, new_voice, dry_run=False, voice_ids=[voice_id, bad_vm_id]
                )
            db.rollback()
        assert enc_file.exists()
        with Session() as db:
            db.delete(db.get(VoiceMessage, bad_vm_id))
            db.delete(db.get(Household, hh2_id))
            db.commit()

        # Real apply rotates only our seeded rows and deletes old .enc after commit
        with Session() as db:
            dev_n = rotate_master_keys.rotate_device_secrets(db, old_dev, new_dev, dry_run=False, hub_ids=[hub_id])
            old_paths = [Path(db.get(VoiceMessage, voice_id).storage_path)]
            voc_n = rotate_master_keys.rotate_voice_messages(
                db, voice_dir, old_voice, new_voice, dry_run=False, voice_ids=[voice_id]
            )
            db.commit()
            rotate_master_keys.cleanup_old_voice_files(old_paths, voice_dir)
            assert dev_n == 1 and voc_n == 1

        with Session() as db:
            rot_hub = db.get(LumoHub, hub_id)
            rot_vm = db.get(VoiceMessage, voice_id)
            with pytest.raises(SecretCryptoError):
                decrypt_device_secret(rot_hub.device_secret_enc, serial, key=old_dev)
            assert decrypt_device_secret(rot_hub.device_secret_enc, serial, key=new_dev) == raw_secret
            new_path = Path(rot_vm.storage_path)
            assert new_path.is_file() and not enc_file.exists()
            plain = voice_crypto.decrypt_voice(
                new_path.read_bytes(), encryption_iv=rot_vm.encryption_iv, sha256_hash=rot_vm.sha256_hash,
                household_id=hh_id, slot_key="greeting", audio_codec="pcm_16k", key=new_voice,
            )
            assert plain == pcm
            codes = set(db.scalars(select(SecurityAuditLog.event_code)))
            assert {"MASTER_DEVICE_KEY_ROTATED", "MASTER_VOICE_KEY_ROTATED"}.issubset(codes)
    finally:
        with Session() as db:
            if voice_id and (v := db.get(VoiceMessage, voice_id)):
                Path(v.storage_path).unlink(missing_ok=True)
                db.delete(v)
            if hub_id and (h := db.get(LumoHub, hub_id)):
                db.delete(h)
            if hh_id and (hrow := db.get(Household, hh_id)):
                db.delete(hrow)
            db.commit()
        engine.dispose()


def test_ota_manifest_signature_and_policy_verification(tmp_path):
    priv = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    priv_pem = priv.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
    pub_pem = priv.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    fw_bin = tmp_path / "lumo-hub-signed.bin"
    fw_bin.write_bytes(b"LUMO_HUB_RELEASE_IMAGE_V2_2_0")
    import hashlib
    digest = hashlib.sha256(fw_bin.read_bytes()).hexdigest()

    manifest = {"version": "2.2.0", "url": "https://ota.luminostech.pro.vn/lumo-hub-2.2.0.bin", "sha256": digest}
    manifest["signature_b64"] = ota_tool.sign_manifest(manifest, priv_pem)
    res = ota_tool.validate_manifest(manifest, current_version="2.1.0", firmware_bin=fw_bin, public_key_pem=pub_pem)
    assert res["ok"] is True and res["signature_verified"] is True

    for bad in (
        {**manifest, "url": "http://ota.luminostech.pro.vn/a.bin"},
        {**manifest, "url": "https://ota.luminostech.tech/a.bin"},
        {**manifest, "url": "https://ota.luminostech.pro.vn:5000/a.bin"},
        {**manifest, "version": "2.1.0"},
        {**manifest, "sha256": "0" * 64},
        {**manifest, "signature_b64": base64.b64encode(b"tampered").decode()},
    ):
        with pytest.raises(ValueError):
            ota_tool.validate_manifest(bad, current_version="2.1.0", firmware_bin=fw_bin, public_key_pem=pub_pem)


def test_pilot_preflight_and_production_invariants():
    assert preflight.validate_compose_file(REPO_ROOT / "docker-compose.prod.yml") == []
    assert preflight.scan_repo_copy(REPO_ROOT) == []

    good_env = {
        "MASTER_VOICE_ENC_KEY": _b64(1),
        "MASTER_DEVICE_SECRET_KEY": _b64(40),
        "INTERNAL_PROXY_TOKEN": "ProxyProdSecretMin32UniqueChars_01928374",
        "SECRET_KEY": "JwtProdSecretKeyMin32UniqueChars_99887766",
        "REDIS_PASSWORD": "RedisProdSecret_123456",
        "POSTGRES_ADMIN_PASSWORD": "AdminDbPassword_9911",
        "LUMO_MIGRATOR_PASSWORD": "MigratorDbPassword_8822",
        "LUMO_APP_PASSWORD": "RuntimeAppDbPass_7733",
        "VAPID_PUBLIC_KEY": "BPubVapidKey1234567890",
        "VAPID_PRIVATE_KEY": "PrivVapidKey1234567890",
        "CORS_ORIGINS": "https://family.luminostech.pro.vn",
        "ALLOWED_ORIGINS": "https://family.luminostech.pro.vn",
        "NEXT_PUBLIC_WS_URL": "wss://ws.luminostech.pro.vn",
        "UVICORN_WORKERS": "2",
    }
    assert preflight.validate_env_dict(good_env) == []

    bad_env = {
        **good_env,
        "MASTER_DEVICE_SECRET_KEY": good_env["MASTER_VOICE_ENC_KEY"],
        "CORS_ORIGINS": "http://family.luminostech.tech:5000",
        "DEV_CREATE_ALL": "true",
    }
    errs = preflight.validate_env_dict(bad_env)
    assert len(errs) >= 3

    guard_ts = (REPO_ROOT / "apps/family-web/src/lib/server/security-guard.ts").read_text(encoding="utf-8")
    assert '"orgs"' in guard_ts and '"lumo"' in guard_ts and '"device"' in guard_ts
    cfg_py = (REPO_ROOT / "backend/app/core/config.py").read_text(encoding="utf-8")
    assert "luminostech.tech" not in cfg_py
