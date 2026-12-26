"""Voice message upload (AES-256-GCM), WAV 44B stream, and Hub sync routes."""
from __future__ import annotations

import asyncio
import io
import shutil
import struct
import subprocess
import wave
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.crud.v2.care import list_voice_messages
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import Household, LumoHub, VoiceMessage
from app.routes.v2._deps import V2ApiError, get_current_v2_user, require_member_or_403, verify_hub_hmac, voice_upload_limiter
from app.schemas.v2.care import VoiceRead
from app.services.v2 import voice_crypto
from app.services.v2.voice_media import (
    MAX_CUSTOM_VOICES,
    VALID_SLOTS,
    device_pcm,
    device_voice_metadata,
    is_valid_slot_key,
    needs_device_conversion,
    new_voice_path,
    stream_response_for_message,
    stream_wav,
    unlink_stored_file,
    write_voice_bytes,
)
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(tags=["v2-voice-messages"])

MAX_UPLOAD_BYTES = 12 * 1024 * 1024
_FFMPEG_SEM = asyncio.Semaphore(2)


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
                raise V2ApiError(422, "AUDIO_DURATION_INVALID", f"Thời lượng ghi âm phải từ 0.5 đến {max_seconds} giây.")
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
        raise V2ApiError(422, "AUDIO_DURATION_INVALID", f"Thời lượng ghi âm phải từ 0.5 đến {max_seconds} giây.")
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


async def _transcode_guarded(raw: bytes, audio_codec: str) -> bytes:
    async with _FFMPEG_SEM:
        return await asyncio.to_thread(_normalize_upload_to_pcm, raw, audio_codec)


async def _upsert_voice_slot(*, household_id: int, slot_key: str, title: str, audio: UploadFile, audio_codec: str, user: User, db: Session) -> VoiceMessage:
    require_member_or_403(db, household_id, user.id)
    if slot_key == "custom":
        slot_key = f"custom_{uuid4().hex[:8]}"
    if not is_valid_slot_key(slot_key):
        raise V2ApiError(422, "INVALID_VOICE_SLOT", "Ô lời nhắn không hợp lệ.")
    clean_title = title.strip()
    if not clean_title or len(clean_title) > 100:
        raise V2ApiError(422, "VALIDATION_ERROR", "Tiêu đề lời nhắn không hợp lệ.")
    if slot_key not in VALID_SLOTS:
        db.scalar(select(Household.id).where(Household.id == household_id).with_for_update())
        custom_ids = list(
            db.scalars(
                select(VoiceMessage.id).where(
                    VoiceMessage.household_id == household_id,
                    VoiceMessage.slot_key.like("custom_%"),
                    VoiceMessage.slot_key != slot_key,
                )
            )
        )
        if len(custom_ids) >= MAX_CUSTOM_VOICES:
            raise V2ApiError(422, "VOICE_LIMIT_REACHED", f"Tối đa {MAX_CUSTOM_VOICES} lời nhắn thêm cho mỗi gia đình.")
    if not voice_upload_limiter.allow(f"voice:{user.id}:{household_id}", 10, 600.0):
        raise V2ApiError(429, "RATE_LIMITED", "Bạn đang tải lên lời nhắn quá nhanh, vui lòng đợi ít phút.")
    raw = await audio.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise V2ApiError(413, "AUDIO_TOO_LARGE", "Tệp ghi âm vượt quá dung lượng cho phép.")

    pcm = await _transcode_guarded(raw, audio_codec)
    enc = voice_crypto.encrypt_voice(pcm, household_id=household_id, slot_key=slot_key, audio_codec=audio_codec)
    target_path = new_voice_path(household_id, slot_key, filename=f"{slot_key}_{uuid4().hex[:12]}.enc")
    await asyncio.to_thread(write_voice_bytes, target_path.with_suffix(".tmp"), target_path, enc.ciphertext)

    now = datetime.now(timezone.utc)
    try:
        existing = db.scalar(
            select(VoiceMessage).where(VoiceMessage.household_id == household_id, VoiceMessage.slot_key == slot_key).with_for_update()
        )
        old_storage_path = existing.storage_path if existing is not None else None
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
        await asyncio.to_thread(unlink_stored_file, str(target_path))
        raise
    if old_storage_path and old_storage_path != str(target_path):
        await asyncio.to_thread(unlink_stored_file, old_storage_path)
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


@router.get("/voice-messages/{vid}/stream")
def stream_voice_message(vid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    msg = db.get(VoiceMessage, vid)
    if msg is None:
        raise V2ApiError(404, "VOICE_NOT_FOUND", "Không tìm thấy lời nhắn.")
    require_member_or_403(db, msg.household_id, user.id)
    return stream_response_for_message(msg)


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
    await asyncio.to_thread(unlink_stored_file, storage_path)
    if hub is not None:
        await ws_manager_v2.send_to_hub(hub.id, {"type": "sync_voices"})
    return {"status": "deleted"}


@router.get("/device/voice-messages")
def device_list_voices(hub_auth: tuple[LumoHub, bytes] = Depends(verify_hub_hmac), db: Session = Depends(get_db)):
    hub, _ = hub_auth
    if hub.household_id is None:
        return []
    rows = list(db.scalars(select(VoiceMessage).where(VoiceMessage.household_id == hub.household_id).order_by(VoiceMessage.id)))
    return [device_voice_metadata(hub, row, normalizer=_normalize_upload_to_pcm) for row in rows]


@router.get("/device/voice-messages/{vid}/audio")
def device_download_voice(vid: int, hub_auth: tuple[LumoHub, bytes] = Depends(verify_hub_hmac), db: Session = Depends(get_db)):
    hub, _ = hub_auth
    if hub.household_id is None:
        raise V2ApiError(403, "HUB_UNCLAIMED", "Thiết bị chưa được gắn vào hộ gia đình.")
    msg = db.get(VoiceMessage, vid)
    if msg is None or msg.household_id != hub.household_id:
        raise V2ApiError(404, "VOICE_NOT_FOUND", "Không tìm thấy lời nhắn.")
    if needs_device_conversion(hub, msg):
        return stream_wav(device_pcm(msg, normalizer=_normalize_upload_to_pcm), "pcm_16k")
    return stream_response_for_message(msg)
