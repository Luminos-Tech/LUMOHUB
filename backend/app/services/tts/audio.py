"""Audio normalization, WAV packaging, and TTS provider error helpers."""
from __future__ import annotations

import base64
import binascii
import io
import json
import logging
import shutil
import struct
import subprocess
import wave

from fastapi import HTTPException
import httpx

SAMPLE_RATE_HZ = 24000
RATE = SAMPLE_RATE_HZ
PCM_BYTES_PER_SAMPLE = 2
CHANNELS = 1
MAX_AUDIO_SECONDS = 60
MAX_AUDIO_BYTES = SAMPLE_RATE_HZ * PCM_BYTES_PER_SAMPLE * MAX_AUDIO_SECONDS  # 2_880_000 bytes
MAX_TEXT_LENGTH = 1000
DEVICE_LEASE_SECONDS = 240
DEVICE_ID_PATTERN = r"^[A-Za-z0-9_-]{1,64}$"

GEMINI_VOICES = {"Kore", "Aoede", "Puck", "Fenrir", "Charon", "Zephyr"}
DEFAULT_BODY_TEMPLATE = {
    "text": "{{text}}",
    "voice": "{{voice}}",
    "format": "pcm_s16le",
    "sample_rate": SAMPLE_RATE_HZ,
}

logger = logging.getLogger("uvicorn.error")


def pcm_to_wav_bytes(pcm_data: bytes, sample_rate: int = SAMPLE_RATE_HZ) -> bytes:
    """Đóng gói PCM16 mono thành file WAV hoàn chỉnh ngay trong RAM."""
    data_len = len(pcm_data)
    byte_rate = sample_rate * CHANNELS * PCM_BYTES_PER_SAMPLE
    block_align = CHANNELS * PCM_BYTES_PER_SAMPLE
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_len,
        b"WAVE",
        b"fmt ",
        16,
        1,
        CHANNELS,
        sample_rate,
        byte_rate,
        block_align,
        PCM_BYTES_PER_SAMPLE * 8,
        b"data",
        data_len,
    )
    return header + pcm_data


def extract_inline_audio_bytes(data: bytes | str) -> bytes:
    """Giải mã inline_data.data từ Gemini SDK (có thể là raw bytes hoặc base64)."""
    if isinstance(data, str):
        return base64.b64decode(data)

    raw = data
    try:
        ascii_data = raw.decode("ascii")
    except UnicodeDecodeError:
        return raw

    try:
        return base64.b64decode(ascii_data, validate=True)
    except binascii.Error:
        return raw


def sample_rate_from_mime(mime_type: str, default: int = SAMPLE_RATE_HZ) -> int:
    """Trích xuất sample rate từ MIME như 'audio/L16;codec=pcm;rate=24000'."""
    for token in (mime_type or "").split(";"):
        token = token.strip()
        if token.startswith("rate="):
            value = token.split("=", 1)[1]
            if value.isdigit():
                return int(value)
    return default


def provider_failure(response: httpx.Response) -> HTTPException:
    """Chỉ đọc mã lỗi đã biết; không ghi body có thể chứa khóa hoặc văn bản."""
    body = bytearray()
    for chunk in response.iter_bytes(chunk_size=4096):
        body.extend(chunk)
        if len(body) > 16384:
            break
    try:
        data = json.loads(body)
        errors = [data.get(key) for key in ("error", "detail")] if isinstance(data, dict) else []
        errors = [error for error in errors if isinstance(error, dict)]
    except (ValueError, UnicodeError):
        errors = []
    known_codes = {
        "invalid_api_key", "insufficient_quota", "credit_balance_exhausted",
        "organization_spend_limit_exceeded", "project_spend_limit_exceeded",
        "organization_usage_limit_exceeded", "rate_limit_exceeded", "slow_down",
        "model_not_found", "invalid_request_error", "unsupported_country_region_territory",
        "missing_api_key", "missing_permissions", "insufficient_permissions", "unusual_activity",
        "quota_exceeded", "voice_not_found", "voice_access_denied", "model_access_denied",
        "subscription_required", "authentication_error", "authorization_error",
        "payment_required", "insufficient_credits",
    }
    code = next(
        (
            value
            for error in errors
            for field in ("code", "status", "type")
            for value in (error.get(field),)
            if isinstance(value, str) and value in known_codes
        ),
        "unknown",
    )
    status = response.status_code
    if code in {"missing_permissions", "insufficient_permissions", "authorization_error"}:
        message = "Khóa API TTS thiếu quyền. Kiểm tra quyền Text to Speech của khóa trong tài khoản nhà cung cấp."
    elif code == "unusual_activity":
        message = "ElevenLabs đã hạn chế tài khoản do phát hiện hoạt động bất thường. Kiểm tra thông báo tài khoản hoặc liên hệ hỗ trợ ElevenLabs."
    elif code in {"voice_access_denied", "model_access_denied", "subscription_required"}:
        message = "Tài khoản API TTS chưa có quyền dùng giọng, model hoặc tính năng này. Kiểm tra quyền truy cập và gói dịch vụ."
    elif status == 402 or code in {"payment_required", "insufficient_credits"}:
        message = "API TTS yêu cầu thanh toán hoặc không đủ credits. Kiểm tra số dư, hạn mức API key và gói dịch vụ của tài khoản nhà cung cấp."
    elif code == "quota_exceeded":
        message = "Tài khoản API TTS hết số dư hoặc chạm hạn mức sử dụng. Kiểm tra hạn mức của tài khoản và API key."
    elif code == "voice_not_found":
        message = "Không tìm thấy Voice ID. Kiểm tra mã giọng trong URL và thư viện giọng của tài khoản ElevenLabs."
    elif code == "missing_api_key":
        message = "API TTS chưa nhận được khóa. Kiểm tra khóa đã lưu và header xác thực xi-api-key nếu dùng ElevenLabs."
    elif code == "invalid_api_key":
        message = "Khóa API TTS không hợp lệ hoặc đã bị thu hồi. Nhập lại khóa của nhà cung cấp."
    elif status == 401:
        message = "API TTS từ chối xác thực. Kiểm tra khóa đã lưu, header xác thực và quyền của khóa."
    elif status == 403:
        message = "API TTS từ chối quyền truy cập. Kiểm tra quyền của khóa, model và giới hạn IP/khu vực."
    elif status == 429 and code in {
        "insufficient_quota", "credit_balance_exhausted", "organization_spend_limit_exceeded",
        "project_spend_limit_exceeded", "organization_usage_limit_exceeded",
    }:
        message = "Tài khoản API TTS hết số dư hoặc chạm hạn mức sử dụng. Kiểm tra Billing và Limits của nhà cung cấp."
    elif status == 429:
        message = "API TTS đang giới hạn yêu cầu. Đợi một lúc rồi thử lại; kiểm tra Limits nếu lỗi tiếp tục."
    elif status == 404 or code == "model_not_found":
        message = "Không tìm thấy URL API TTS hoặc model, hoặc khóa chưa có quyền dùng model đó."
    elif status in {400, 422}:
        message = "API TTS không chấp nhận cấu hình. Kiểm tra model, voice và JSON request."
        param = next((error.get("param") for error in errors if isinstance(error.get("param"), str)), None)
        if isinstance(param, str) and param in {"model", "input", "voice", "response_format", "speed", "instructions"}:
            message += f" Trường cần kiểm tra: {param}."
    elif status >= 500:
        message = "Dịch vụ TTS hoặc proxy phía nhà cung cấp đang lỗi. Thử lại sau."
    else:
        message = "API TTS từ chối yêu cầu. Kiểm tra URL, khóa và JSON request."
    logger.warning("TTS provider rejected request: upstream_status=%s code=%s", status, code)
    return HTTPException(502, f"{message} (API HTTP {status}; code={code})")


def _resample_wav_in_python(data: bytes) -> bytes | None:
    """Chuyển WAV PCM bất kỳ về PCM16 mono 24 kHz không cần ffmpeg."""
    try:
        with wave.open(io.BytesIO(data), "rb") as source:
            channels = source.getnchannels()
            sampwidth = source.getsampwidth()
            framerate = source.getframerate()
            frames = source.readframes(source.getnframes())
    except (wave.Error, EOFError):
        return None

    if (channels, sampwidth, framerate) == (1, 2, RATE):
        return frames

    if sampwidth not in (1, 2, 3, 4) or channels not in (1, 2) or framerate <= 0:
        return None

    try:
        import audioop  # type: ignore

        pcm = frames
        if sampwidth != 2:
            pcm = audioop.lin2lin(pcm, sampwidth, 2)
        if channels == 2:
            pcm = audioop.tomono(pcm, 2, 0.5, 0.5)
        if framerate != RATE:
            pcm, _ = audioop.ratecv(pcm, 2, 1, framerate, RATE, None)
        return pcm
    except ImportError:
        pass

    # Pure-Python fallback nếu Python >= 3.13 bỏ audioop
    if sampwidth != 2:
        return None
    total_samples = len(frames) // (2 * channels)
    if total_samples == 0:
        return b""
    unpacked = struct.unpack(f"<{total_samples * channels}h", frames[: total_samples * 2 * channels])
    if channels == 2:
        mono = [(unpacked[i] + unpacked[i + 1]) // 2 for i in range(0, len(unpacked), 2)]
    else:
        mono = list(unpacked)
    if not (8000 <= framerate <= 192000):
        return None
    if framerate == RATE:
        return struct.pack(f"<{len(mono)}h", *mono)
    out_len = max(1, int(round(len(mono) * RATE / framerate)))
    if out_len > MAX_AUDIO_BYTES // 2:
        return None
    resampled = []
    ratio = (len(mono) - 1) / max(1, out_len - 1)
    for idx in range(out_len):
        pos = idx * ratio
        lo = int(pos)
        hi = min(lo + 1, len(mono) - 1)
        frac = pos - lo
        val = int(mono[lo] * (1.0 - frac) + mono[hi] * frac)
        resampled.append(max(-32768, min(32767, val)))
    return struct.pack(f"<{len(resampled)}h", *resampled)


def _transcode_with_pyav(data: bytes, input_format: str) -> bytes | None:
    """Fallback chuyển MP3/WAV sang PCM16 mono 24 kHz bằng PyAV nếu thiếu ffmpeg."""
    try:
        import av  # type: ignore
    except ImportError:
        return None

    try:
        container = av.open(io.BytesIO(data), format=input_format)
        resampler = av.AudioResampler(format="s16", layout="mono", rate=RATE)
        chunks: list[bytes] = []
        total_bytes = 0
        for frame in container.decode(audio=0):
            for out_frame in resampler.resample(frame):
                raw = out_frame.to_ndarray().tobytes()
                chunks.append(raw)
                total_bytes += len(raw)
                if total_bytes > MAX_AUDIO_BYTES:
                    break
            if total_bytes > MAX_AUDIO_BYTES:
                break
        for out_frame in resampler.resample(None):
            raw = out_frame.to_ndarray().tobytes()
            chunks.append(raw)
            total_bytes += len(raw)
        container.close()
        return b"".join(chunks)[:MAX_AUDIO_BYTES]
    except Exception:
        return None


def transcode(data: bytes, input_format: str) -> bytes:
    """Chuyển MP3/WAV khác định dạng sang PCM16 mono 24 kHz chuẩn cho ESP32."""
    executable = shutil.which("ffmpeg")
    if executable:
        try:
            result = subprocess.run(
                [
                    executable,
                    "-nostdin",
                    "-v", "error",
                    "-protocol_whitelist", "pipe",
                    "-f", input_format,
                    "-i", "pipe:0",
                    "-t", str(MAX_AUDIO_SECONDS + 1),
                    "-f", "s16le",
                    "-acodec", "pcm_s16le",
                    "-ar", str(RATE),
                    "-ac", "1",
                    "pipe:1",
                ],
                input=data,
                capture_output=True,
                timeout=30,
                check=False,
            )
        except subprocess.TimeoutExpired as exc:
            raise HTTPException(502, "Audio conversion timed out") from exc
        if result.returncode == 0 and result.stdout:
            return result.stdout

    wav_fallback = _resample_wav_in_python(data)
    if wav_fallback is not None:
        return wav_fallback

    pyav_fallback = _transcode_with_pyav(data, input_format)
    if pyav_fallback is not None:
        return pyav_fallback

    if not executable:
        raise HTTPException(503, "Install ffmpeg to convert MP3/noncanonical WAV")
    raise HTTPException(502, "Unable to decode provider audio")


def normalize_audio(data: bytes, fmt: str) -> bytes:
    """Chuẩn hóa audio nhà cung cấp trả về thành PCM16 mono 24 kHz cho ESP32."""
    normalized_fmt = (fmt or "pcm").lower().strip()
    if normalized_fmt in {"pcm", "pcm_24000", "pcm_s16le"}:
        pcm = data
    elif normalized_fmt == "wav":
        try:
            with wave.open(io.BytesIO(data), "rb") as source:
                if (source.getnchannels(), source.getsampwidth(), source.getframerate()) == (1, 2, RATE):
                    pcm = source.readframes(source.getnframes())
                else:
                    pcm = transcode(data, "wav")
        except (wave.Error, EOFError):
            raise HTTPException(502, "Invalid WAV from TTS")
    elif normalized_fmt == "mp3":
        pcm = transcode(data, "mp3")
    else:
        raise HTTPException(503, "TTS_RESPONSE_FORMAT must be pcm, wav or mp3")

    if not pcm or len(pcm) % 2 or len(pcm) > MAX_AUDIO_BYTES:
        raise HTTPException(502, "TTS must return 0 < duration <= 60s of PCM16 mono 24kHz")
    return pcm
