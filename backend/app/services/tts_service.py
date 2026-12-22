"""Backward-compatible facade for modularized TTS service (`app.services.tts`)."""
from __future__ import annotations

import httpx

from app.core.config import settings as app_settings
from app.services.tts.audio import (
    CHANNELS,
    DEFAULT_BODY_TEMPLATE,
    DEVICE_ID_PATTERN,
    DEVICE_LEASE_SECONDS,
    GEMINI_VOICES,
    MAX_AUDIO_BYTES,
    MAX_AUDIO_SECONDS,
    MAX_TEXT_LENGTH,
    PCM_BYTES_PER_SAMPLE,
    RATE,
    SAMPLE_RATE_HZ,
    _resample_wav_in_python,
    _transcode_with_pyav,
    extract_inline_audio_bytes,
    logger,
    normalize_audio,
    pcm_to_wav_bytes,
    provider_failure,
    sample_rate_from_mime,
    transcode,
)
from app.services.tts.providers import (
    _cache_digest,
    _default_settings,
    _detect_lang,
    _split_text_for_google,
    _synthesize_elevenlabs,
    _synthesize_gemini,
    _synthesize_google_translate,
    _synthesize_http,
    _synthesize_tone,
    synthesize_pcm,
)
from app.services.tts.queue import (
    TTSJobQueue,
    cached_pcm,
    get_effective_settings,
    tts_queue,
)

__all__ = [
    "CHANNELS",
    "DEFAULT_BODY_TEMPLATE",
    "DEVICE_ID_PATTERN",
    "DEVICE_LEASE_SECONDS",
    "GEMINI_VOICES",
    "MAX_AUDIO_BYTES",
    "MAX_AUDIO_SECONDS",
    "MAX_TEXT_LENGTH",
    "PCM_BYTES_PER_SAMPLE",
    "RATE",
    "SAMPLE_RATE_HZ",
    "TTSJobQueue",
    "app_settings",
    "cached_pcm",
    "extract_inline_audio_bytes",
    "get_effective_settings",
    "httpx",
    "logger",
    "normalize_audio",
    "pcm_to_wav_bytes",
    "provider_failure",
    "sample_rate_from_mime",
    "synthesize_pcm",
    "transcode",
    "tts_queue",
]
