"""Cross-verify Phase 1.5 C firmware against Backend v2 contracts & sim_hub_ws.py."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
FW_DIR = ROOT / "firmware" / "lumo-hub"


def check_partitions_and_assets() -> None:
    def parse_part(path: Path) -> list[tuple[str, str, int, int]]:
        rows = []
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = [p.strip() for p in line.split(",")]
            rows.append((parts[0], parts[2], int(parts[3], 16), int(parts[4], 16)))
        return rows

    p4 = parse_part(FW_DIR / "partitions.csv")
    assert any(n == "storage" and st == "littlefs" and sz == 0x270000 for n, st, _, sz in p4)
    assert p4[-1][2] + p4[-1][3] == 0x400000

    p16 = parse_part(FW_DIR / "partitions_16mb_ota.csv")
    assert any(n == "storage" and st == "littlefs" and sz == 0x9E0000 for n, st, _, sz in p16)
    assert p16[-1][2] + p16[-1][3] == 0x1000000

    sdk = (FW_DIR / "sdkconfig.defaults").read_text(encoding="utf-8")
    for required_cfg in (
        "CONFIG_BT_NIMBLE_MAX_CONNECTIONS=3",
        "CONFIG_BT_NIMBLE_ROLE_PERIPHERAL=y",
        "CONFIG_BT_NIMBLE_ROLE_BROADCASTER=y",
        "CONFIG_BT_NIMBLE_SECURITY_ENABLE=y",
        "CONFIG_BT_NIMBLE_NVS_PERSIST=y",
    ):
        assert required_cfg in sdk, f"Missing Hub sdkconfig flag: {required_cfg}"
    active_cfg = [ln.strip() for ln in sdk.splitlines() if ln.strip() and not ln.strip().startswith("#")]
    assert not any(ln.startswith("CONFIG_SPIFFS") or ln.startswith("CONFIG_FATFS") for ln in active_cfg)

    band_dir = ROOT / "firmware" / "lumo-band"
    band_sdk = (band_dir / "sdkconfig.defaults").read_text(encoding="utf-8")
    for required_band_cfg in (
        "CONFIG_BT_NIMBLE_SECURITY_ENABLE=y",
        "CONFIG_BT_NIMBLE_SM_SC=y",
        "CONFIG_BT_NIMBLE_NVS_PERSIST=y",
    ):
        assert required_band_cfg in band_sdk, f"Missing Band sdkconfig flag: {required_band_cfg}"
    assert "lumo_band_proto.c" in (band_dir / "main" / "CMakeLists.txt").read_text(encoding="utf-8")
    band_main = (band_dir / "src" / "main.c").read_text(encoding="utf-8")
    assert "0xf0, 0xde, 0xbc, 0x9a" in band_main and "0xf1, 0xde, 0xbc, 0x9a" in band_main

    wavs = sorted((FW_DIR / "littlefs").glob("*.wav"))
    assert {w.name for w in wavs} == {"beep.wav", "checkLife.wav", "LumoHello.wav", "off.wav", "risk.wav"}
    total_wav_bytes = sum(w.stat().st_size for w in wavs)
    for w in wavs:
        with wave.open(str(w), "rb") as wf:
            assert wf.getnchannels() == 1 and wf.getsampwidth() == 2 and wf.getframerate() == 16000
    assert total_wav_bytes + 4 * 480000 < 0x270000 - 16384
    print(f"PASS: partitions & LittleFS WAVs ({total_wav_bytes} B + 4x15s pcm_16k fits 4MB)")


def check_hygiene() -> None:
    forbidden = [
        "esp_spiffs", "/spiffs", "fatfs", "oled", "ssd1306", "sh1106",
        "api.luminostech.tech", "lumohub.luminostech.tech", "lumo.vanha2301.online",
        "/api/v1/", "?device_id=",
    ]
    main_files = [
        p for p in (FW_DIR / "main").rglob("*")
        if p.suffix in {".c", ".h", ".yml", ".projbuild"} or p.name == "CMakeLists.txt"
    ]
    for p in main_files:
        txt = p.read_text(encoding="utf-8", errors="replace")
        low = txt.lower()
        for pat in forbidden:
            if pat in low:
                for idx, line in enumerate(low.splitlines(), 1):
                    if pat in line and not (
                        pat == "oled" and any(k in line for k in ("removed", "táº¯t", "no-oled", "no oled", "khÃ´ng cÃ³ oled"))
                    ):
                        raise AssertionError(f"Forbidden token {pat!r} in {p.relative_to(ROOT)}:{idx}")
        if p.suffix in {".c", ".h"} and p.name not in {
            "lumo_hub_cnn_model.h", "lumo_hub_feature_model.h", "lumo_hub_rf_model.h",
            "audio_player.c", "web_portal.c", "wifi_manager.c", "mic.c", "record.c",
        }:
            lines = len(txt.splitlines())
            assert lines <= 350, f"{p.relative_to(ROOT)} exceeds 350 lines ({lines})"
    assert not (FW_DIR / "spiffs").exists()
    assert not (FW_DIR / "main" / "http_api").exists()
    print("PASS: hygiene (zero SPIFFS/FATFS/OLED/v1/legacy-domains; new C/H <= 350 lines)")


def _run_backend_container_check(vec_json: str) -> tuple[bytes, str]:
    inner_script = r"""
import base64, hashlib, hmac, json, sys
sys.path.insert(0, "/repo/backend")
sys.path.insert(0, "/repo/scripts")
from app.core.security_v2 import parse_hub_headers, verify_hub_signature, InMemoryNonceStore, canonical_request
from app.schemas.v2.device import BandPair
from app.schemas.v2.incident import CheckinEvent, SafetyEvent
from app.services.v2.voice_crypto import encrypt_voice, stream_voice_wav
import sim_hub_ws

vec = json.load(sys.stdin)
secret = bytes.fromhex("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
store = InMemoryNonceStore()

for key, method, path, body in [
    ("ws", "GET", "/ws/lumo", b""),
    ("audio", "POST", "/api/v2/lumo/audio", b"RIFF_FAKE_WAV_BODY"),
    ("telemetry", "POST", "/api/v2/lumo/telemetry", b'{"rssi_dbm":-56,"battery_pct":95}'),
    ("vlist", "GET", "/api/v2/device/voice-messages", b""),
    ("vaud", "GET", "/api/v2/device/voice-messages/5/audio", b""),
]:
    h = vec[key]
    raw_hdrs = {
        "X-Device-Serial": h["serial"],
        "X-Timestamp": h["ts"],
        "X-Nonce": h["nonce"],
        "X-Signature": h["sig"],
    }
    parsed = parse_hub_headers(raw_hdrs)
    verify_hub_signature(
        secret=secret, method=method, path=path, headers=parsed,
        body=body, now=float(int(h["ts"])), store=store, boot_floor=0,
    )
    # Exact canonical parity with sim_hub_ws
    canon = canonical_request(method, path, int(h["ts"]), h["nonce"], body)
    expected_sig = hmac.new(secret, canon, hashlib.sha256).hexdigest()
    assert expected_sig == h["sig"], (key, expected_sig, h["sig"])

sim_hdrs = sim_hub_ws.sign_headers(
    serial_code="LH2-SIMTEST1", device_secret=secret,
    method="POST", path="/api/v2/lumo/audio", body=b"RIFF_FAKE_WAV_BODY", timestamp=1795582805,
)
assert set(sim_hdrs.keys()) == {"X-Device-Serial", "X-Timestamp", "X-Nonce", "X-Signature"}

contracts = json.load(open("/repo/backend/tests/fixtures/v2_contracts.json", encoding="utf-8"))
ci = CheckinEvent.model_validate(vec["checkin_json"])
assert ci.source == "hub_button"
fall = SafetyEvent.model_validate(vec["fall_json"])
assert fall.event == "critical_fall" and fall.band_slot == 1 and fall.occurred_at == 0 and fall.uptime_offset_ms == 3500
sos = SafetyEvent.model_validate(vec["sos_json"])
assert sos.event == "sos_button" and sos.band_slot is None
assert {"hello", "heartbeat", "checkin_event", "safety_event", "voice_sync_ack", "ping"}.issubset(
    {x["type"] for x in contracts["websocket"]["/ws/lumo"]}
)
bd = vec["band_discovered_json"]
assert bd["type"] == "band_discovered" and bd["rssi_dbm"] > -55
bp = BandPair(slot_index=bd["suggested_slot"], ble_mac=bd["ble_mac"])
assert bd["qr_payload"] == f"LUMOBAND:{bp.ble_mac.upper()}"

pcm_samples = b"\x34\x12" * 12000
enc = encrypt_voice(pcm_samples, household_id=1, slot_key="greeting", audio_codec="pcm_24k", key=b"K" * 32)
wav_bytes = b"".join(stream_voice_wav(
    enc.ciphertext, encryption_iv=enc.encryption_iv, sha256_hash=enc.sha256_hash,
    household_id=1, slot_key="greeting", audio_codec="pcm_24k", key=b"K" * 32,
))
sr, parsed_pcm = sim_hub_ws._parse_wav_44(wav_bytes)
assert sr == 24000 and hashlib.sha256(parsed_pcm).hexdigest() == enc.sha256_hash
print(json.dumps({"wav_b64": base64.b64encode(wav_bytes).decode(), "sha256": enc.sha256_hash}))
"""
    res = subprocess.run(
        [
            "docker", "run", "--rm", "-i",
            "--entrypoint", "python",
            "-e", "DATABASE_URL=sqlite:///:memory:",
            "-e", "VAPID_PUBLIC_KEY=test",
            "-e", "VAPID_PRIVATE_KEY=test",
            "-v", f"{ROOT}:/repo:ro",
            os.environ.get("LUMOHUB_PARITY_BACKEND_IMAGE", "lumohub-lumo-api:latest"),
            "-c", inner_script,
        ],
        input=vec_json,
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(f"Container check failed ({res.returncode}):\nSTDOUT:{res.stdout}\nSTDERR:{res.stderr}")
    payload = json.loads(res.stdout.strip())
    return base64.b64decode(payload["wav_b64"]), payload["sha256"]


def wsl_path_for(path: Path) -> str:
    return subprocess.check_output(
        ["wsl", "wslpath", "-u", path.as_posix()], text=True
    ).strip()


def check_c_parity() -> None:
    wsl_fw = wsl_path_for(FW_DIR)
    c_srcs = (
        "main/storage/lumo_storage.c main/hw/lumo_hw.c main/button/lumo_gesture.c "
        "main/ble/lumo_imu_ai.c main/ble/lumo_imu_ai_models.c main/ble/lumo_band_state.c "
        "main/ble/lumo_band_policy.c main/wifi/lumo_ble_prov_fsm.c "
        "main/hw/lumo_led_rmt.c main/net/lumo_uplink.c main/ota/lumo_ota_policy.c "
        "../lumo-band/src/lumo_band_proto.c "
        "main/net/lumo_hmac.c main/net/lumo_wav_verify.c main/net/lumo_config_store.c "
        "main/net/lumo_event_queue.c tests/host_verify/test_ble_phase2.c "
        "tests/host_verify/test_prod_phase3.c tests/host_verify/test_hub_v2.c"
    )
    with tempfile.TemporaryDirectory() as td:
        wsl_bin = wsl_path_for(Path(td) / "test_hub_v2")
        subprocess.run(
            ["wsl", "bash", "-lc", f"cd {shlex.quote(wsl_fw)} && gcc -std=c11 -Wall -Wextra -Werror -O2 -Imain -I../lumo-band/include {c_srcs} -lm -o {shlex.quote(wsl_bin)} && {shlex.quote(wsl_bin)}"],
            check=True,
        )
        vec_json = subprocess.check_output(["wsl", wsl_bin, "--emit-vectors"], text=True).strip()
        wav_bytes, sha_hex = _run_backend_container_check(vec_json)

        wav_p = Path(td) / "test_stream.wav"
        wav_p.write_bytes(wav_bytes)
        wsl_path = wsl_path_for(wav_p)
        out = subprocess.check_output(
            ["wsl", wsl_bin, "--verify-wav", wsl_path, sha_hex], text=True
        ).strip()
        assert out == "WAV_VERIFY=OK sr=24000 ch=1 bits=16 bytes=24000", out

        bad_wav = bytearray(wav_bytes)
        bad_wav[100] ^= 0xFF
        wav_p.write_bytes(bytes(bad_wav))
        res = subprocess.run(
            ["wsl", wsl_bin, "--verify-wav", wsl_path, sha_hex],
            capture_output=True, text=True, check=False,
        )
        assert res.returncode != 0 and "WAV_VERIFY=FAIL" in res.stdout

    print("PASS: C <-> Backend v2 (security_v2 + voice_crypto + Pydantic + sim_hub_ws) parity 100%")


def check_cmake_and_includes() -> None:
    main_dir = FW_DIR / "main"
    cmake = (main_dir / "CMakeLists.txt").read_text(encoding="utf-8")
    blocks = re.findall(r"idf_component_register\((.*?)\)", cmake, re.S)
    assert len(blocks) == 4, f"Expected 4 CMake modes, found {len(blocks)}"
    idf_prefixes = (
        "freertos/", "esp_", "driver/", "nvs", "nimble/", "host/", "services/",
        "mbedtls/", "lwip/", "cJSON.h", "sdkconfig.h", "soc/", "hal/", "rom/",
        "mdns.h", "store/", "sys/", "os/", "modlog/", "console/",
        "wifi_provisioning/", "protocomm",
    )
    for blk in blocks:
        srcs_m = re.search(r"SRCS\s+(.*?)INCLUDE_DIRS", blk, re.S)
        inc_m = re.search(r"INCLUDE_DIRS\s+(.*?)REQUIRES", blk, re.S)
        assert srcs_m and inc_m
        srcs = re.findall(r'"([^"]+)"', srcs_m.group(1))
        incs = re.findall(r'"([^"]+)"', inc_m.group(1))
        inc_paths = [main_dir / i for i in incs]
        for s in srcs:
            src_file = main_dir / s
            assert src_file.exists(), f"Missing CMake source: {s}"
            for ln, line in enumerate(src_file.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                m = re.match(r'\s*#\s*include\s+"([^"]+)"', line)
                if not m:
                    continue
                inc = m.group(1)
                if any(inc.startswith(p) for p in idf_prefixes):
                    continue
                ok = (src_file.parent / inc).exists() or any((p / inc).exists() for p in inc_paths)
                assert ok, f"Unresolved include {inc!r} at {s}:{ln}"
    print("PASS: CMake 4 modes & local #includes")


def check_prod_security() -> None:
    p16 = FW_DIR / "partitions_16mb_ota_secure.csv"
    rows = []
    for line in p16.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            c = [x.strip() for x in line.split(",")]
            rows.append((c[0], int(c[3], 16), int(c[4], 16), c[5] if len(c) > 5 else ""))
    by = {r[0]: r for r in rows}
    assert min(r[1] for r in rows) >= 0x12000 + 0x1000, "secure table must start after partition table"
    assert by["ota_0"][2] == 0x300000 and by["ota_1"][2] == 0x300000
    assert by["storage"][2] == 0x9E0000 and by["storage"][1] + by["storage"][2] == 0x1000000
    assert by["nvs_key"][3] == "encrypted"
    prev_end = 0
    for r in sorted(rows, key=lambda x: x[1]):
        assert r[1] >= prev_end, f"partition overlap at {r[0]}"
        prev_end = r[1] + r[2]

    prod = (FW_DIR / "sdkconfig.defaults.prod16mb").read_text(encoding="utf-8")
    for flag in ("# CONFIG_NVS_ENCRYPTION is not set", "CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE=y",
                 "CONFIG_LUMO_PROD_STRICT_TLS=y", "CONFIG_LUMO_POWER_SENSE_ENABLED=y",
                 "CONFIG_LUMO_LED_RMT_ENABLED=y", "CONFIG_LUMO_LTE_ENABLED=y",
                 "CONFIG_BT_NIMBLE_MAX_CONNECTIONS=3"):
        assert flag in prod, f"prod16mb missing {flag}"
    sec = (FW_DIR / "sdkconfig.defaults.prod_security").read_text(encoding="utf-8")
    for flag in ("CONFIG_SECURE_BOOT_V2_ENABLED=y", "CONFIG_SECURE_FLASH_ENC_ENABLED=y",
                 "CONFIG_NVS_ENCRYPTION=y", "CONFIG_NVS_SEC_KEY_PROTECT_USING_FLASH_ENC=y",
                 "CONFIG_SECURE_SIGNED_ON_UPDATE=y", "CONFIG_SECURE_BOOT_BUILD_SIGNED_BINARIES=n",
                 "CONFIG_PARTITION_TABLE_OFFSET=0x12000"):
        assert flag in sec, f"prod_security missing {flag}"
    assert "SECURE_BOOT_SIGNING_KEY" not in sec

    fw_root = ROOT / "firmware"
    for p in fw_root.rglob("*"):
        if p.is_file() and "node_modules" not in p.parts:
            assert p.suffix.lower() not in {".pem", ".key", ".p12", ".pfx"}, f"key file in repo: {p}"
            if p.suffix.lower() in {".c", ".h", ".md", ".csv", ".py", ".txt", ".yml", ".defaults", ".conf", ".overlay"} \
                    or p.name.startswith("sdkconfig"):
                body = p.read_text(encoding="utf-8", errors="ignore")
                for marker in ("BEGIN " + "PRIVATE KEY", "BEGIN RSA " + "PRIVATE KEY"):
                    assert marker not in body, f"private key text in {p}"

    nrf = fw_root / "lumo-band" / "nrf52840"
    for f in ("CMakeLists.txt", "prj.conf", "src/main_nrf52840.c"):
        assert (nrf / f).exists(), f"missing nrf52840/{f}"
    nsrc = (nrf / "src" / "main_nrf52840.c").read_text(encoding="utf-8")
    assert "0x12345678, 0x1234, 0x5678, 0x1234, 0x56789abcdef0" in nsrc
    assert "0x56789abcdef1" in nsrc and "lumo_band_encode_0x02" in nsrc and "lumo_band_encode_0x03" in nsrc
    assert 'CONFIG_BT_DEVICE_NAME="LUMO Band v2"' in (nrf / "prj.conf").read_text(encoding="utf-8")
    print("PASS: prod security overlays, secure partitions, no private keys, nRF52840 target")


if __name__ == "__main__":
    check_partitions_and_assets()
    check_cmake_and_includes()
    check_hygiene()
    check_prod_security()
    check_c_parity()
