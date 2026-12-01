"""Voice message upload (AES-256-GCM), WAV 44B stream, and Hub sync routes."""
from __future__ import annotations

import asyncio
import hashlib
import io
import shutil
import struct
import subprocess
import wave
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from cryptography.exceptions import InvalidTag
from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import settings
from app.crud.v2.care import list_voice_messages
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import LumoHub, VoiceMessage
from app.routes.v2._deps import V2ApiError, get_current_v2_user, require_member_or_403, verify_hub_hmac
from app.schemas.v2.care import VoiceRead
from app.services.v2 import voice_crypto
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(tags=["v2-voice-messages"])

MAX_UPLOAD_BYTES = 12 * 1024 * 1024
VALID_SLOTS = {"greeting", "health", "checkin", "medicine"}


def _storage_root() -> Path:
    root = Path(settings.VOICE_STORAGE_DIR).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def _new_voice_path(household_id: int, slot_key: str) -> Path:
    if slot_key not in VALID_SLOTS:
        raise V2ApiError(422, "INVALID_VOICE_SLOT", "Ô lời nhắn không hợp lệ.")
    root = _storage_root()
    target = (root / f"hh_{household_id}" / f"{slot_key}_{uuid4().hex[:12]}.enc").resolve()
    if not target.is_relative_to(root):
        raise V2ApiError(400, "INVALID_STORAGE_PATH", "Đường dẫn lưu trữ không hợp lệ.")
    target.parent.mkdir(parents=True, exist_ok=True)
    return target


def _unlink_stored_file(storage_path: str | None) -> None:
    if not storage_path:
        return
    try:
        target = Path(storage_path).resolve()
        if target.is_relative_to(_storage_root()) and target.exists():
            target.unlink()
    except OSError:
        pass


def _resolve_existing_path(storage_path: str) -> Path:
    root = _storage_root()
    path = Path(storage_path).resolve()
    if not path.is_relative_to(root) or not path.exists():
        raise V2ApiError(404, "VOICE_FILE_NOT_FOUND", "Không tìm thấy tệp ghi âm.")
    return path


def _wav_bytes_to_pcm(data: bytes, target_rate: int, *, max_seconds: int = 30) -> bytes | None:
    try:
        with wave.open(io.BytesIO(data), "rb") as wf:
            ch, sw, sr = wf.getnchannels(), wf.getsampwidth(), wf.getframerate()
            if ch not in (1, 2) or sw != 2 or sr <= 0:
                return None
            if not (8000 <= sr <= 192000):
                raise V2ApiError(
                    422,
                    "UNSUPPORTED_AUDIO",
                    "Tần số lấy mẫu của tệp WAV không hợp lệ (hỗ trợ 8.000–192.000 Hz).",
                )
            nframes = wf.getnframes()
            if nframes > sr * (max_seconds + 2):
                raise V2ApiError(
                    422,
                    "AUDIO_DURATION_INVALID",
                    f"Thời lượng ghi âm phải từ 0.5 đến {max_seconds} giây.",
                )
            frames = wf.readframes(nframes)
    except (wave.Error, EOFError):
        return None
    total = len(frames) // (2 * ch)
    if total == 0:
        return b""
    samples = struct.unpack(f"<{total * ch}h", frames[: total * 2 * ch])
    mono = [(samples[i] + samples[i + 1]) // 2 for i in range(0, len(samples), 2)] if ch == 2 else list(samples)
    if sr == target_rate:
        return struct.pack(f"<{len(mono)}h", *mono)
    out_len = max(1, int(round(len(mono) * target_rate / sr)))
    if out_len > target_rate * (max_seconds + 2):
        raise V2ApiError(
            422,
            "AUDIO_DURATION_INVALID",
            f"Thời lượng ghi âm phải từ 0.5 đến {max_seconds} giây.",
        )
    ratio = (len(mono) - 1) / max(1, out_len - 1)
    resampled = [
        max(-32768, min(32767, int(mono[int(i * ratio)] * (1.0 - (i * ratio - int(i * ratio))) + mono[min(int(i * ratio) + 1, len(mono) - 1)] * (i * ratio - int(i * ratio)))))
        for i in range(out_len)
    ]
    return struct.pack(f"<{len(resampled)}h", *resampled)


def _normalize_upload_to_pcm(data: bytes, codec: str) -> bytes:
    if codec not in voice_crypto.PROFILES:
        raise V2ApiError(422, "INVALID_CODEC", "Định dạng âm thanh không được hỗ trợ.")
    target_rate, max_seconds = voice_crypto.PROFILES[codec]
    pcm = _wav_bytes_to_pcm(data, target_rate, max_seconds=max_seconds)
    if pcm is None:
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise V2ApiError(422, "UNSUPPORTED_AUDIO", "Vui lòng tải lên tệp WAV hoặc cài ffmpeg trên máy chủ.")
        try:
            res = subprocess.run(
                [ffmpeg, "-nostdin", "-v", "error", "-protocol_whitelist", "pipe", "-i", "pipe:0", "-t", str(max_seconds + 1), "-f", "s16le", "-acodec", "pcm_s16le", "-ar", str(target_rate), "-ac", "1", "pipe:1"],
                input=data, capture_output=True, timeout=20, check=False,
            )
        except subprocess.TimeoutExpired as exc:
            raise V2ApiError(422, "AUDIO_TRANSCODE_TIMEOUT", "Quá thời gian xử lý tệp âm thanh.") from exc
        if res.returncode != 0:
            raise V2ApiError(422, "UNSUPPORTED_AUDIO", "Không thể giải mã tệp âm thanh.")
        pcm = res.stdout
    try:
        voice_crypto.validate_pcm(pcm, codec)
    except ValueError as exc:
        raise V2ApiError(422, "AUDIO_DURATION_INVALID", f"Thời lượng ghi âm phải từ 0.5 đến {max_seconds} giây.") from exc
    return pcm


def _write_voice_bytes(tmp_path: Path, target_path: Path, data: bytes) -> None:
    tmp_path.write_bytes(data)
    tmp_path.replace(target_path)


async def _upsert_voice_slot(*, household_id: int, slot_key: str, title: str, audio: UploadFile, audio_codec: str, user: User, db: Session) -> VoiceMessage:
    require_member_or_403(db, household_id, user.id)
    if slot_key not in VALID_SLOTS:
        raise V2ApiError(422, "INVALID_VOICE_SLOT", "Ô lời nhắn phải là greeting, health, checkin hoặc medicine.")
    clean_title = title.strip()
    if not clean_title or len(clean_title) > 100:
        raise V2ApiError(422, "VALIDATION_ERROR", "Tiêu đề lời nhắn không hợp lệ.")
    raw = await audio.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise V2ApiError(413, "AUDIO_TOO_LARGE", "Tệp ghi âm vượt quá dung lượng cho phép.")

    pcm = await asyncio.to_thread(_normalize_upload_to_pcm, raw, audio_codec)
    enc = voice_crypto.encrypt_voice(pcm, household_id=household_id, slot_key=slot_key, audio_codec=audio_codec)
    existing = db.scalar(
        select(VoiceMessage).where(VoiceMessage.household_id == household_id, VoiceMessage.slot_key == slot_key)
    )
    old_storage_path = existing.storage_path if existing is not None else None
    target_path = _new_voice_path(household_id, slot_key)
    await asyncio.to_thread(_write_voice_bytes, target_path.with_suffix(".tmp"), target_path, enc.ciphertext)

    now = datetime.now(timezone.utc)
    try:
        stmt = insert(VoiceMessage).values(
            household_id=household_id, uploaded_by_user_id=user.id, slot_key=slot_key, title=clean_title,
            storage_path=str(target_path), encryption_iv=enc.encryption_iv, audio_codec=enc.audio_codec,
            duration_ms=enc.duration_ms, sha256_hash=enc.sha256_hash, synced_to_hub_at=None, updated_at=now,
        )
        msg = db.scalars(
            stmt.on_conflict_do_update(
                index_elements=[VoiceMessage.household_id, VoiceMessage.slot_key],
                set_={
                    "uploaded_by_user_id": user.id, "title": clean_title, "storage_path": str(target_path),
                    "encryption_iv": enc.encryption_iv, "audio_codec": enc.audio_codec, "duration_ms": enc.duration_ms,
                    "sha256_hash": enc.sha256_hash, "synced_to_hub_at": None, "updated_at": now,
                },
            ).returning(VoiceMessage),
            execution_options={"populate_existing": True},
        ).one()
        hub = db.scalar(select(LumoHub).where(LumoHub.household_id == household_id))
        db.commit()
    except Exception:
        _unlink_stored_file(str(target_path))
        raise
    if old_storage_path and old_storage_path != str(target_path):
        _unlink_stored_file(old_storage_path)
    if hub is not None:
        await ws_manager_v2.send_to_hub(hub.id, {"type": "sync_voices"})
    return msg


@router.get("/households/{household_id}/voice-messages", response_model=list[VoiceRead])
def get_voice_messages(household_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    try:
        return list_voice_messages(db, household_id, user.id)
    except PermissionError as exc:
        raise V2ApiError(403, "HOUSEHOLD_FORBIDDEN", "Bạn không thuộc hộ gia đình này.") from exc


@router.post("/households/{household_id}/voice-messages", response_model=VoiceRead)
async def upload_voice_message(
    household_id: int, slot_key: str = Form(...), title: str = Form(...), audio: UploadFile = File(...),
    audio_codec: str = Form("pcm_24k"), user: User = Depends(get_current_v2_user), db: Session = Depends(get_db),
):
    return await _upsert_voice_slot(household_id=household_id, slot_key=slot_key, title=title, audio=audio, audio_codec=audio_codec, user=user, db=db)


@router.put("/households/{household_id}/voice-messages/{slot_key}", response_model=VoiceRead)
async def put_voice_message(
    household_id: int, slot_key: str, title: str = Form(...), audio: UploadFile = File(...),
    audio_codec: str = Form("pcm_24k"), user: User = Depends(get_current_v2_user), db: Session = Depends(get_db),
):
    return await _upsert_voice_slot(household_id=household_id, slot_key=slot_key, title=title, audio=audio, audio_codec=audio_codec, user=user, db=db)


def _decrypt_message_pcm(msg: VoiceMessage) -> bytes:
    ciphertext = _resolve_existing_path(msg.storage_path).read_bytes()
    try:
        return voice_crypto.decrypt_voice(
            ciphertext, encryption_iv=msg.encryption_iv, sha256_hash=msg.sha256_hash,
            household_id=msg.household_id, slot_key=msg.slot_key, audio_codec=msg.audio_codec,
        )
    except (InvalidTag, ValueError) as exc:
        raise V2ApiError(500, "VOICE_DECRYPT_ERROR", "Không thể giải mã tệp lời nhắn.") from exc


def _needs_device_conversion(hub: LumoHub, msg: VoiceMessage) -> bool:
    capabilities = hub.capabilities or []
    return msg.audio_codec == "pcm_24k" and "audio_16k" in capabilities and "audio_24k" not in capabilities


def _device_pcm(msg: VoiceMessage) -> bytes:
    source_rate, _ = voice_crypto.PROFILES["pcm_24k"]
    target_rate, max_seconds = voice_crypto.PROFILES["pcm_16k"]
    pcm = _decrypt_message_pcm(msg)[:source_rate * 2 * max_seconds]
    wav = voice_crypto.wav_header(len(pcm), source_rate) + pcm
    return _normalize_upload_to_pcm(wav, "pcm_16k")


def device_voice_metadata(hub: LumoHub, msg: VoiceMessage) -> dict:
    codec, digest, duration = msg.audio_codec, msg.sha256_hash, msg.duration_ms
    if _needs_device_conversion(hub, msg):
        codec = "pcm_16k"
        pcm = _device_pcm(msg)
        digest = hashlib.sha256(pcm).hexdigest()
        duration = voice_crypto.validate_pcm(pcm, codec)
    return {"id": msg.id, "slot_key": msg.slot_key, "audio_codec": codec, "sha256": digest, "duration_ms": duration}


def _stream_wav(pcm: bytes, codec: str) -> StreamingResponse:
    header = voice_crypto.wav_header(len(pcm), voice_crypto.PROFILES[codec][0])

    def iter_wav():
        yield header
        for offset in range(0, len(pcm), 65536):
            yield pcm[offset : offset + 65536]

    return StreamingResponse(
        iter_wav(), media_type="audio/wav",
        headers={"Cache-Control": "no-store", "Content-Length": str(len(header) + len(pcm))},
    )


def _stream_response_for_message(msg: VoiceMessage) -> StreamingResponse:
    return _stream_wav(_decrypt_message_pcm(msg), msg.audio_codec)


@router.get("/voice-messages/{vid}/stream")
def stream_voice_message(vid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    msg = db.get(VoiceMessage, vid)
    if msg is None:
        raise V2ApiError(404, "VOICE_NOT_FOUND", "Không tìm thấy lời nhắn.")
    require_member_or_403(db, msg.household_id, user.id)
    return _stream_response_for_message(msg)


@router.delete("/voice-messages/{vid}")
async def delete_voice_message(vid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    msg = db.get(VoiceMessage, vid)
    if msg is None:
        raise V2ApiError(404, "VOICE_NOT_FOUND", "Không tìm thấy lời nhắn.")
    require_member_or_403(db, msg.household_id, user.id)
    household_id, storage_path = msg.household_id, msg.storage_path
    db.delete(msg)
    hub = db.scalar(select(LumoHub).where(LumoHub.household_id == household_id))
    db.commit()
    try:
        target = Path(storage_path).resolve()
        if target.is_relative_to(_storage_root()) and target.exists():
            target.unlink()
    except OSError:
        pass
    if hub is not None:
        await ws_manager_v2.send_to_hub(hub.id, {"type": "sync_voices"})
    return {"status": "deleted"}


@router.get("/device/voice-messages")
def device_list_voices(hub_auth: tuple[LumoHub, bytes] = Depends(verify_hub_hmac), db: Session = Depends(get_db)):
    hub, _ = hub_auth
    if hub.household_id is None:
        return []
    rows = list(db.scalars(select(VoiceMessage).where(VoiceMessage.household_id == hub.household_id).order_by(VoiceMessage.id)))
    return [device_voice_metadata(hub, row) for row in rows]


@router.get("/device/voice-messages/{vid}/audio")
def device_download_voice(vid: int, hub_auth: tuple[LumoHub, bytes] = Depends(verify_hub_hmac), db: Session = Depends(get_db)):
    hub, _ = hub_auth
    if hub.household_id is None:
        raise V2ApiError(403, "HUB_UNCLAIMED", "Thiết bị chưa được gắn vào hộ gia đình.")
    msg = db.get(VoiceMessage, vid)
    if msg is None or msg.household_id != hub.household_id:
        raise V2ApiError(404, "VOICE_NOT_FOUND", "Không tìm thấy lời nhắn.")
    if _needs_device_conversion(hub, msg):
        return _stream_wav(_device_pcm(msg), "pcm_16k")
    return _stream_response_for_message(msg)
