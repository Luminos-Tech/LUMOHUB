"""Modular TTS package (audio helpers, provider adapters, and SQLite WAL job queue)."""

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
    extract_inline_audio_bytes,
    normalize_audio,
    pcm_to_wav_bytes,
    provider_failure,
    sample_rate_from_mime,
    transcode,
)
from app.services.tts.providers import synthesize_pcm
from app.services.tts.queue import TTSJobQueue, cached_pcm, get_effective_settings, tts_queue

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
    "cached_pcm",
    "extract_inline_audio_bytes",
    "get_effective_settings",
    "normalize_audio",
    "pcm_to_wav_bytes",
    "provider_failure",
    "sample_rate_from_mime",
    "synthesize_pcm",
    "transcode",
    "tts_queue",
]
