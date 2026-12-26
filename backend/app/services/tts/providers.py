"""TTS provider synthesis adapters and SHA-256 cache key calculation."""
from __future__ import annotations

import hashlib
import ipaddress
import json
import math
import re
import socket
import struct
import sys
from typing import Any
from urllib.parse import quote, urlparse

from fastapi import HTTPException
import httpx

from app.core.config import settings as app_settings
from app.services.tts.audio import (
    DEFAULT_BODY_TEMPLATE,
    GEMINI_VOICES,
    MAX_AUDIO_BYTES,
    RATE,
    extract_inline_audio_bytes,
    logger,
    normalize_audio,
    pcm_to_wav_bytes,
    provider_failure,
    sample_rate_from_mime,
)


def _split_text_for_google(text: str, max_len: int = 180) -> list[str]:
    """Chia văn bản dài thành các đoạn <= 180 ký tự cho Google Translate TTS."""
    clean = " ".join(text.strip().split())
    if len(clean) <= max_len:
        return [clean] if clean else []

    chunks: list[str] = []
    sentences = re.split(r"(?<=[.!?;,\n])\s+", clean)
    current = ""
    for sentence in sentences:
        if not sentence:
            continue
        if len(sentence) > max_len:
            if current:
                chunks.append(current)
                current = ""
            words = sentence.split(" ")
            buf = ""
            for word in words:
                candidate = f"{buf} {word}".strip() if buf else word
                if len(candidate) <= max_len:
                    buf = candidate
                else:
                    if buf:
                        chunks.append(buf)
                    buf = word[:max_len]
            if buf:
                current = buf
            continue
        candidate = f"{current} {sentence}".strip() if current else sentence
        if len(candidate) <= max_len:
            current = candidate
        else:
            if current:
                chunks.append(current)
            current = sentence
    if current:
        chunks.append(current)
    return chunks


def _detect_lang(text: str, default: str = "vi") -> str:
    if any(ord(ch) > 127 for ch in text):
        return "vi"
    return default


def _synthesize_tone() -> bytes:
    return b"".join(
        struct.pack("<h", int(6000 * math.sin(2 * math.pi * 440 * i / RATE)))
        for i in range(RATE)
    )


def _validate_http_tts_url(url: str) -> None:
    try:
        parsed = urlparse(url)
    except ValueError as exc:
        raise HTTPException(503, "TTS_URL is invalid") from exc
    if parsed.scheme != "https":
        raise HTTPException(503, "TTS_URL requires HTTPS")
    if parsed.username is not None or parsed.password is not None or not parsed.hostname:
        raise HTTPException(503, "TTS_URL host is invalid")
    host = parsed.hostname.lower().rstrip(".")
    allowed = app_settings.tts_allowed_hosts_set
    if allowed and host not in allowed:
        raise HTTPException(503, "TTS_URL host is not in TTS_ALLOWED_HOSTS")
    if host not in allowed:
        if host == "localhost" or host.endswith((".local", ".internal", ".localhost")):
            raise HTTPException(503, "TTS_URL host is forbidden")
        try:
            addresses = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
        except OSError as exc:
            raise HTTPException(502, "TTS_URL host resolution failed") from exc
        if not addresses or any(not ipaddress.ip_address(res[4][0]).is_global for res in addresses):
            raise HTTPException(503, "TTS_URL host did not resolve publicly")


def _synthesize_http(text: str, cfg: dict[str, Any]) -> bytes:
    url = str(cfg.get("tts_url", "")).strip()
    if not url:
        raise HTTPException(503, "TTS API is not configured; set TTS_PROVIDER and TTS_URL")
    _validate_http_tts_url(url)

    prefix = str(cfg.get("auth_prefix", "Bearer")).strip()
    secret = str(cfg.get("tts_key", "") or "")
    value = f"{prefix} {secret}" if prefix else secret
    headers = {str(cfg.get("auth_header", "Authorization")): value} if secret else {}

    variables = {
        "text": text,
        "voice": str(cfg.get("voice", "default")),
        "model": str(cfg.get("model", "")),
    }

    def render_template(val: Any) -> Any:
        if isinstance(val, str):
            return re.sub(r"\{\{(text|voice|model)\}\}", lambda match: variables[match[1]], val)
        if isinstance(val, list):
            return [render_template(item) for item in val]
        if isinstance(val, dict):
            return {key: render_template(item) for key, item in val.items()}
        return val

    template = cfg.get("body_template") or DEFAULT_BODY_TEMPLATE
    payload = render_template(template)

    try:
        with httpx.Client(timeout=40, follow_redirects=False, trust_env=False) as client:
            with client.stream("POST", url, headers=headers, json=payload) as response:
                if response.status_code != 200:
                    raise provider_failure(response)
                if "json" in response.headers.get("content-type", "").lower():
                    logger.warning("TTS provider returned JSON instead of binary audio")
                    raise HTTPException(502, "This adapter expects binary audio, not a JSON audio URL")
                chunks, size = [], 0
                for chunk in response.iter_bytes():
                    size += len(chunk)
                    if size > 12 * 1024 * 1024:
                        raise HTTPException(502, "TTS response too large")
                    chunks.append(chunk)
    except httpx.TimeoutException:
        logger.warning("TTS connection timed out after 40 seconds")
        raise HTTPException(502, "API TTS phản hồi quá chậm. Kiểm tra kết nối mạng của server và thử lại.") from None
    except httpx.HTTPError as error:
        logger.warning("TTS connection failed: error_type=%s", type(error).__name__)
        raise HTTPException(502, "TTS connection failed")

    return normalize_audio(b"".join(chunks), str(cfg.get("format", "pcm")))


def _synthesize_elevenlabs(text: str, cfg: dict[str, Any]) -> bytes:
    api_key = str(cfg.get("elevenlabs_key") or cfg.get("tts_key") or app_settings.ELEVENLABS_API_KEY or "").strip()
    if not api_key:
        raise HTTPException(503, "ELEVENLABS_API_KEY is not configured")

    voice = str(cfg.get("voice") or "").strip()
    if not voice or voice in GEMINI_VOICES or voice == "default":
        voice = str(cfg.get("elevenlabs_voice_id") or app_settings.ELEVENLABS_VOICE_ID or "21m00Tcm4TlvDq8ikWAM").strip()

    model = str(cfg.get("model") or app_settings.TTS_MODEL or "eleven_flash_v2_5").strip() or "eleven_flash_v2_5"
    el_cfg = {
        "tts_url": f"https://api.elevenlabs.io/v1/text-to-speech/{quote(voice, safe='')}?output_format=pcm_24000",
        "tts_key": api_key,
        "auth_header": "xi-api-key",
        "auth_prefix": "",
        "voice": voice,
        "model": model,
        "format": "pcm",
        "body_template": {
            "text": "{{text}}",
            "model_id": "{{model}}",
        },
    }
    return _synthesize_http(text, el_cfg)


def _synthesize_google_translate(text: str, cfg: dict[str, Any]) -> bytes:
    chunks_text = _split_text_for_google(text)
    if not chunks_text:
        raise HTTPException(422, "Text cannot be empty")
    lang = str(cfg.get("lang") or _detect_lang(text, "vi")).strip() or "vi"
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        ),
        "Referer": "https://translate.google.com/",
    }
    pcm_parts: list[bytes] = []
    try:
        with httpx.Client(timeout=10, follow_redirects=False, trust_env=False) as client:
            for part in chunks_text:
                resp = client.get(
                    "https://translate.google.com/translate_tts",
                    params={"ie": "UTF-8", "q": part, "tl": lang, "client": "tw-ob"},
                    headers=headers,
                )
                if resp.status_code != 200 or not resp.content:
                    raise HTTPException(502, f"Google Translate TTS failed (HTTP {resp.status_code})")
                pcm_parts.append(normalize_audio(resp.content, "mp3"))
    except httpx.TimeoutException:
        raise HTTPException(502, "Google Translate TTS timed out") from None
    except httpx.HTTPError as error:
        logger.warning("Google Translate TTS failed: error_type=%s", type(error).__name__)
        raise HTTPException(502, "Google Translate TTS connection failed") from None

    pcm = b"".join(pcm_parts)
    if not pcm or len(pcm) % 2 or len(pcm) > MAX_AUDIO_BYTES:
        raise HTTPException(502, "TTS audio length out of bounds")
    return pcm


def _synthesize_gemini(text: str, cfg: dict[str, Any]) -> bytes:
    api_key = str(cfg.get("gemini_key") or app_settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        raise HTTPException(503, "GEMINI_API_KEY not set")

    from google import genai
    import google.genai.types as gtypes

    voice_name = str(cfg.get("voice") or "Kore").strip()
    if voice_name not in GEMINI_VOICES:
        voice_name = "Kore"

    client = genai.Client(api_key=api_key)
    resp = client.models.generate_content(
        model="gemini-2.5-flash-preview-tts",
        contents=text,
        config=gtypes.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=gtypes.SpeechConfig(
                voice_config=gtypes.VoiceConfig(
                    prebuilt_voice_config=gtypes.PrebuiltVoiceConfig(
                        voice_name=voice_name,
                    )
                )
            ),
        ),
    )
    candidates = getattr(resp, "candidates", None) or []
    if not candidates:
        raise HTTPException(502, "Gemini TTS returned no candidates")
    parts = getattr(getattr(candidates[0], "content", None), "parts", None) or []
    if not parts or not getattr(parts[0], "inline_data", None):
        raise HTTPException(502, "Gemini TTS returned no inline audio")

    inline_data = parts[0].inline_data
    audio_bytes = extract_inline_audio_bytes(inline_data.data)
    mime_type = getattr(inline_data, "mime_type", "") or ""
    if mime_type == "audio/wav":
        return normalize_audio(audio_bytes, "wav")

    sample_rate = sample_rate_from_mime(mime_type, default=RATE)
    if sample_rate == RATE:
        return normalize_audio(audio_bytes, "pcm")
    return normalize_audio(pcm_to_wav_bytes(audio_bytes, sample_rate=sample_rate), "wav")


def synthesize_pcm(
    text: str,
    voice: str | None = None,
    override_settings: dict[str, Any] | None = None,
) -> bytes:
    """Tổng hợp giọng nói thành PCM16 mono 24 kHz theo provider được cấu hình."""
    from app.services.tts.queue import get_effective_settings as _fallback_get_effective

    facade = sys.modules.get("app.services.tts_service")
    eff_fn = getattr(facade, "get_effective_settings", None) or _fallback_get_effective
    cfg = eff_fn(override_settings, voice=voice)
    provider = str(cfg.get("provider") or "auto").lower().strip()

    if provider == "tone":
        return _synthesize_tone()
    if provider == "http":
        return _synthesize_http(text, cfg)
    if provider == "elevenlabs":
        return _synthesize_elevenlabs(text, cfg)
    if provider == "google_translate":
        return _synthesize_google_translate(text, cfg)
    if provider == "gemini":
        return _synthesize_gemini(text, cfg)

    if provider not in {"", "auto"}:
        raise HTTPException(503, f"Unsupported TTS provider: {provider}")

    # auto mode: ưu tiên HTTP adapter -> ElevenLabs Flash -> Gemini -> Google Translate
    if str(cfg.get("tts_url") or "").strip():
        return _synthesize_http(text, cfg)

    if str(cfg.get("elevenlabs_key") or app_settings.ELEVENLABS_API_KEY or "").strip():
        try:
            return _synthesize_elevenlabs(text, cfg)
        except Exception as exc:
            logger.warning("ElevenLabs TTS fallback triggered: %s", type(exc).__name__)

    if str(cfg.get("gemini_key") or app_settings.GEMINI_API_KEY or "").strip():
        try:
            return _synthesize_gemini(text, cfg)
        except Exception as exc:
            logger.warning("Gemini TTS fallback to fast engine triggered: %s", type(exc).__name__)

    return _synthesize_google_translate(text, cfg)


def _default_settings() -> dict[str, Any]:
    return {
        "provider": app_settings.TTS_PROVIDER or "auto",
        "tts_url": app_settings.TTS_URL or "",
        "tts_key": app_settings.TTS_API_KEY or "",
        "voice": app_settings.TTS_VOICE or "Kore",
        "model": app_settings.TTS_MODEL or "eleven_flash_v2_5",
        "format": app_settings.TTS_RESPONSE_FORMAT or "pcm",
        "auth_header": app_settings.TTS_AUTH_HEADER or "Authorization",
        "auth_prefix": app_settings.TTS_AUTH_PREFIX or "Bearer",
        "body_template": dict(DEFAULT_BODY_TEMPLATE),
        "revision": "1",
    }


def _cache_digest(text: str, cfg: dict[str, Any]) -> str:
    """Băm SHA-256 không chứa secret để dùng chung cache PCM an toàn."""
    provider = str(cfg.get("provider") or "auto").lower().strip()
    if provider in {"", "auto"}:
        if str(cfg.get("tts_url") or "").strip():
            effective_mode = "http"
        elif str(cfg.get("elevenlabs_key") or app_settings.ELEVENLABS_API_KEY or "").strip():
            effective_mode = "elevenlabs"
        elif str(cfg.get("gemini_key") or app_settings.GEMINI_API_KEY or "").strip():
            effective_mode = "gemini"
        else:
            effective_mode = "google_translate"
    else:
        effective_mode = provider

    cache_input = {
        "provider": effective_mode,
        "tts_url": cfg.get("tts_url", ""),
        "voice": cfg.get("voice", "Kore"),
        "model": cfg.get("model", ""),
        "format": cfg.get("format", "pcm"),
        "revision": cfg.get("revision", "1"),
        "body_template": cfg.get("body_template", DEFAULT_BODY_TEMPLATE),
        "lang": cfg.get("lang", ""),
        "text": text,
    }
    return hashlib.sha256(
        json.dumps(cache_input, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()
