"""Local/LAN LUMO Hub v2 hardware simulator (HMAC-SHA256 + /ws/lumo + /api/v2)."""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import hmac
import ipaddress
import json
import secrets
import struct
import sys
import time
import uuid
from urllib.parse import urlparse

import httpx
import websockets


def _assert_local_or_lan(base_url: str) -> None:
    host = (urlparse(base_url).hostname or "").strip().lower()
    if host in {"localhost", "127.0.0.1", "::1"}:
        return
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback:
            return
    except ValueError:
        pass
    raise ValueError(f"Refusing non-local simulator target host: {host!r}")


def sign_headers(
    *,
    serial_code: str,
    device_secret: bytes,
    method: str,
    path: str,
    body: bytes = b"",
    timestamp: int | None = None,
) -> dict[str, str]:
    ts = int(time.time()) if timestamp is None else timestamp
    nonce = secrets.token_urlsafe(16)
    body_hash = hashlib.sha256(body).hexdigest()
    canonical = "\n".join((method.upper(), path, str(ts), nonce, body_hash)).encode()
    sig = hmac.new(device_secret, canonical, hashlib.sha256).hexdigest()
    return {
        "X-Device-Serial": serial_code,
        "X-Timestamp": str(ts),
        "X-Nonce": nonce,
        "X-Signature": sig,
    }


def _parse_wav_44(wav_bytes: bytes) -> tuple[int, bytes]:
    if len(wav_bytes) < 44 or wav_bytes[:4] != b"RIFF" or wav_bytes[8:12] != b"WAVE":
        raise ValueError("Invalid RIFF/WAVE header")
    channels, sample_rate, _, _, bits_per_sample = struct.unpack("<HHIIH", wav_bytes[22:36])
    data_len = struct.unpack("<I", wav_bytes[40:44])[0]
    if wav_bytes[36:40] != b"data" or channels != 1 or bits_per_sample != 16:
        raise ValueError("Unexpected WAV format (expected mono 16-bit PCM)")
    pcm = wav_bytes[44:]
    if len(pcm) != data_len:
        raise ValueError(f"WAV data length mismatch: header={data_len}, actual={len(pcm)}")
    return sample_rate, pcm


async def run_simulation(
    *,
    base_url: str,
    serial_code: str,
    secret_hex: str,
    trigger_sos: bool = True,
    download_voices: bool = True,
) -> dict:
    _assert_local_or_lan(base_url)
    secret = bytes.fromhex(secret_hex)
    http_base = base_url.rstrip("/")
    parsed = urlparse(http_base)
    ws_scheme = "wss" if parsed.scheme == "https" else "ws"
    ws_base = f"{ws_scheme}://{parsed.netloc}"

    summary: dict = {"serial_code": serial_code, "voices_verified": 0}
    async with httpx.AsyncClient(base_url=http_base, timeout=15.0) as client:
        time_resp = await client.get("/api/v2/time")
        time_resp.raise_for_status()
        unix_ts = int(time_resp.json()["unix_ts"])
        clock_offset = unix_ts - int(time.time())
        summary["unix_ts"] = unix_ts

        def _now_ts() -> int:
            return int(time.time()) + clock_offset

        ws_headers = sign_headers(
            serial_code=serial_code,
            device_secret=secret,
            method="GET",
            path="/ws/lumo",
            body=b"",
            timestamp=_now_ts(),
        )
        async with websockets.connect(f"{ws_base}/ws/lumo", additional_headers=ws_headers) as ws:
            ready = json.loads(await asyncio.wait_for(ws.recv(), timeout=5.0))
            if ready.get("type") != "ready":
                raise RuntimeError(f"Unexpected first WS frame: {ready}")
            summary["ws_ready"] = True

            await ws.send(json.dumps({
                "type": "hello",
                "serial_code": serial_code,
                "fw": "2.1.0-sim",
                "capabilities": ["audio_24k", "ble_2slot", "littlefs"],
            }))
            sync_cfg = json.loads(await asyncio.wait_for(ws.recv(), timeout=5.0))
            summary["sync_config_type"] = sync_cfg.get("type")

            hb = {
                "type": "heartbeat",
                "rssi_dbm": -56,
                "battery_pct": 95,
                "is_charging_ac": True,
                "mic_muted_hw": False,
                "bands": [{"slot": 1, "mac": "AA:BB:CC:DD:EE:01", "connected": True, "battery_pct": 88, "steps": 1200, "activity_min": 25}],
            }
            await ws.send(json.dumps(hb))

            tel_body = json.dumps(hb).encode()
            tel_hdrs = sign_headers(
                serial_code=serial_code,
                device_secret=secret,
                method="POST",
                path="/api/v2/lumo/telemetry",
                body=tel_body,
                timestamp=_now_ts(),
            )
            tel_hdrs["Content-Type"] = "application/json"
            tel_res = await client.post("/api/v2/lumo/telemetry", content=tel_body, headers=tel_hdrs)
            tel_res.raise_for_status()

            await ws.send(json.dumps({
                "type": "checkin_event",
                "event_uuid": str(uuid.uuid4()),
                "occurred_at": _now_ts(),
                "uptime_offset_ms": 0,
                "source": "hub_button",
            }))

            if trigger_sos:
                await ws.send(json.dumps({
                    "type": "safety_event",
                    "event_uuid": str(uuid.uuid4()),
                    "occurred_at": _now_ts(),
                    "uptime_offset_ms": 0,
                    "event": "sos_button",
                    "band_slot": None,
                    "ai_class": None,
                    "ai_confidence_pct": None,
                }))

            if download_voices:
                list_hdrs = sign_headers(
                    serial_code=serial_code,
                    device_secret=secret,
                    method="GET",
                    path="/api/v2/device/voice-messages",
                    timestamp=_now_ts(),
                )
                voices_res = await client.get("/api/v2/device/voice-messages", headers=list_hdrs)
                voices_res.raise_for_status()
                for item in voices_res.json():
                    vid = item["id"]
                    audio_path = f"/api/v2/device/voice-messages/{vid}/audio"
                    aud_hdrs = sign_headers(
                        serial_code=serial_code,
                        device_secret=secret,
                        method="GET",
                        path=audio_path,
                        timestamp=_now_ts(),
                    )
                    aud_res = await client.get(audio_path, headers=aud_hdrs)
                    aud_res.raise_for_status()
                    sr, pcm = _parse_wav_44(aud_res.content)
                    digest = hashlib.sha256(pcm).hexdigest()
                    if digest != item["sha256"]:
                        raise RuntimeError(f"Voice SHA mismatch for id={vid}")
                    await ws.send(json.dumps({
                        "type": "voice_sync_ack",
                        "voice_message_id": vid,
                        "sha256": digest,
                        "status": "synced",
                    }))
                    summary["voices_verified"] += 1
                    summary["last_voice_sr"] = sr

            await ws.send(json.dumps({"type": "ping"}))
            pong = json.loads(await asyncio.wait_for(ws.recv(), timeout=5.0))
            while pong.get("type") == "sync_config":
                pong = json.loads(await asyncio.wait_for(ws.recv(), timeout=5.0))
            summary["pong"] = pong.get("type") == "pong"
    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="LUMO Hub v2 WebSocket & HMAC simulator (localhost/LAN only)")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--serial", required=True)
    parser.add_argument("--secret-hex", required=True)
    parser.add_argument("--no-sos", action="store_true")
    parser.add_argument("--no-voices", action="store_true")
    args = parser.parse_args(argv)

    result = asyncio.run(
        run_simulation(
            base_url=args.base_url,
            serial_code=args.serial,
            secret_hex=args.secret_hex,
            trigger_sos=not args.no_sos,
            download_voices=not args.no_voices,
        )
    )
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
