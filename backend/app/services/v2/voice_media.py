"""Encrypted voice message storage, decryption, transcoding adapter, and WAV streaming."""
from __future__ import annotations

import hashlib
import io
from pathlib import Path
import shutil
import struct
import subprocess
from typing import Callable
from uuid import uuid4
import wave

from cryptography.exceptions import InvalidTag
from fastapi.responses import StreamingResponse

from app.core.config import settings
from app.models.v2 import LumoHub, VoiceMessage
from app.routes.v2._deps import V2ApiError
from app.services.v2 import voice_crypto

VALID_SLOTS = voice_crypto.PRESET_SLOTS
MAX_CUSTOM_VOICES = 12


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


def normalize_upload_to_pcm(data: bytes, codec: str) -> bytes:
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


_normalize_upload_to_pcm = normalize_upload_to_pcm


def is_valid_slot_key(slot_key: str) -> bool:
    return voice_crypto.is_valid_voice_slot(slot_key)


def storage_root() -> Path:
    root = Path(settings.VOICE_STORAGE_DIR).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def new_voice_path(household_id: int, slot_key: str, *, filename: str | None = None) -> Path:
    if not is_valid_slot_key(slot_key):
        raise V2ApiError(422, "INVALID_VOICE_SLOT", "Ô lời nhắn không hợp lệ.")
    root = storage_root()
    leaf = filename or f"{slot_key}_{uuid4().hex[:12]}.enc"
    target = (root / f"hh_{household_id}" / leaf).resolve()
    if not target.is_relative_to(root):
        raise V2ApiError(400, "INVALID_STORAGE_PATH", "Đường dẫn lưu trữ không hợp lệ.")
    target.parent.mkdir(parents=True, exist_ok=True)
    return target


def unlink_stored_file(storage_path: str | None) -> None:
    if not storage_path:
        return
    try:
        target = Path(storage_path).resolve()
        if target.is_relative_to(storage_root()) and target.exists():
            target.unlink()
    except OSError:
        pass


def resolve_existing_path(storage_path: str) -> Path:
    root = storage_root()
    path = Path(storage_path).resolve()
    if not path.is_relative_to(root) or not path.exists():
        raise V2ApiError(404, "VOICE_FILE_NOT_FOUND", "Không tìm thấy tệp ghi âm.")
    return path


def write_voice_bytes(tmp_path: Path, target_path: Path, data: bytes) -> None:
    tmp_path.write_bytes(data)
    tmp_path.replace(target_path)


def decrypt_message_pcm(msg: VoiceMessage) -> bytes:
    ciphertext = resolve_existing_path(msg.storage_path).read_bytes()
    try:
        return voice_crypto.decrypt_voice(
            ciphertext,
            encryption_iv=msg.encryption_iv,
            sha256_hash=msg.sha256_hash,
            household_id=msg.household_id,
            slot_key=msg.slot_key,
            audio_codec=msg.audio_codec,
        )
    except (InvalidTag, ValueError) as exc:
        raise V2ApiError(500, "VOICE_DECRYPT_ERROR", "Không thể giải mã tệp lời nhắn.") from exc


def needs_device_conversion(hub: LumoHub, msg: VoiceMessage) -> bool:
    capabilities = hub.capabilities or []
    return msg.audio_codec == "pcm_24k" and "audio_16k" in capabilities and "audio_24k" not in capabilities


def device_pcm(msg: VoiceMessage, normalizer: Callable[[bytes, str], bytes] | None = None) -> bytes:
    if normalizer is None:
        normalizer = normalize_upload_to_pcm
    source_rate, _ = voice_crypto.PROFILES["pcm_24k"]
    _, max_seconds = voice_crypto.PROFILES["pcm_16k"]
    pcm = decrypt_message_pcm(msg)[: source_rate * 2 * max_seconds]
    wav = voice_crypto.wav_header(len(pcm), source_rate) + pcm
    return normalizer(wav, "pcm_16k")


def device_voice_metadata(hub: LumoHub, msg: VoiceMessage, normalizer: Callable[[bytes, str], bytes] | None = None) -> dict:
    codec, digest, duration = msg.audio_codec, msg.sha256_hash, msg.duration_ms
    if needs_device_conversion(hub, msg):
        codec = "pcm_16k"
        pcm = device_pcm(msg, normalizer=normalizer)
        digest = hashlib.sha256(pcm).hexdigest()
        duration = voice_crypto.validate_pcm(pcm, codec)
    return {"id": msg.id, "slot_key": msg.slot_key, "audio_codec": codec, "sha256": digest, "duration_ms": duration}


def stream_wav(pcm: bytes, codec: str) -> StreamingResponse:
    header = voice_crypto.wav_header(len(pcm), voice_crypto.PROFILES[codec][0])

    def iter_wav():
        yield header
        for offset in range(0, len(pcm), 65536):
            yield pcm[offset : offset + 65536]

    return StreamingResponse(
        iter_wav(),
        media_type="audio/wav",
        headers={"Cache-Control": "no-store", "Content-Length": str(len(header) + len(pcm))},
    )


def stream_response_for_message(msg: VoiceMessage) -> StreamingResponse:
    return stream_wav(decrypt_message_pcm(msg), msg.audio_codec)


def pcm_24k_for_stream(msg: VoiceMessage, normalizer: Callable[[bytes, str], bytes] | None = None) -> bytes:
    """Decrypt a saved voice message as mono 24 kHz PCM16 for on-demand Hub streaming."""
    pcm = decrypt_message_pcm(msg)
    if msg.audio_codec == "pcm_24k":
        return pcm
    if normalizer is None:
        normalizer = normalize_upload_to_pcm
    source_rate = voice_crypto.PROFILES[msg.audio_codec][0]
    return normalizer(voice_crypto.wav_header(len(pcm), source_rate) + pcm, "pcm_24k")
