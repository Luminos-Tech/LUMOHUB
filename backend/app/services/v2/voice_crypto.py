"""Bounded PCM16 mono encryption. Authenticate the entire bounded ciphertext
BEFORE yielding audio: unauthenticated GCM plaintext must never reach listeners.
File IO belongs to the route/storage layer; this module never writes plaintext.
AAD binds ciphertext to household, slot and codec; persist metadata together.
"""
import base64
import hashlib
import hmac
import os
import re
import struct
from dataclasses import dataclass
from typing import Iterator
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from app.core.config import settings

PROFILES = {"pcm_16k": (16000, 15), "pcm_24k": (24000, 30)}
MAX_CIPHERTEXT_BYTES = 24000 * 2 * 30 + 16
PRESET_SLOTS = frozenset({"greeting", "health", "checkin", "medicine"})
CUSTOM_SLOT_RE = re.compile(r"^custom_[a-z0-9]{4,12}$")


def is_valid_voice_slot(slot_key: str) -> bool:
    return slot_key in PRESET_SLOTS or bool(CUSTOM_SLOT_RE.fullmatch(slot_key))


@dataclass(frozen=True)
class EncryptedVoice:
    ciphertext: bytes  # includes trailing 16-byte GCM authentication tag
    encryption_iv: str  # base64 12-byte nonce, fits VARCHAR(32)
    sha256_hash: str  # SHA-256 of plaintext PCM (Hub verifies same digest)
    duration_ms: int
    audio_codec: str


def validate_pcm(pcm: bytes, audio_codec: str) -> int:
    if audio_codec not in PROFILES:
        raise ValueError("Unsupported PCM codec")
    rate, seconds = PROFILES[audio_codec]
    if not isinstance(pcm, bytes) or len(pcm) % 2 or not rate <= len(pcm) <= rate * 2 * seconds:
        raise ValueError("PCM must be mono signed 16-bit, at least 500ms and within profile limit")
    return len(pcm) * 1000 // (rate * 2)


def _aad(household_id: int, slot_key: str, audio_codec: str) -> bytes:
    if household_id <= 0 or not is_valid_voice_slot(slot_key):
        raise ValueError("Invalid voice owner/slot")
    if audio_codec not in PROFILES:
        raise ValueError("Unsupported PCM codec")
    return f"lumo-voice:v1:{household_id}:{slot_key}:{audio_codec}".encode()


def encrypt_voice(pcm: bytes, *, household_id: int, slot_key: str,
                  audio_codec: str = "pcm_24k", key: bytes | None = None) -> EncryptedVoice:
    duration = validate_pcm(pcm, audio_codec)
    aad = _aad(household_id, slot_key, audio_codec)
    iv = os.urandom(12)
    ciphertext = AESGCM(settings.voice_key_bytes() if key is None else key).encrypt(iv, pcm, aad)
    return EncryptedVoice(ciphertext, base64.b64encode(iv).decode(),
                          hashlib.sha256(pcm).hexdigest(), duration, audio_codec)


def decrypt_voice(ciphertext: bytes, *, encryption_iv: str, sha256_hash: str,
                  household_id: int, slot_key: str, audio_codec: str = "pcm_24k",
                  key: bytes | None = None) -> bytes:
    """Raises InvalidTag on tampering; ValueError on malformed/oversized audio.
    Never stream plaintext before AESGCM.decrypt has validated its authentication tag.
    """
    aad = _aad(household_id, slot_key, audio_codec)
    rate, seconds = PROFILES[audio_codec]
    if not isinstance(ciphertext, bytes) or not rate + 16 <= len(ciphertext) <= rate * 2 * seconds + 16:
        raise ValueError("Encrypted voice exceeds profile size limits")
    iv = base64.b64decode(encryption_iv, validate=True)
    if len(iv) != 12:
        raise ValueError("GCM IV must be 12 bytes")
    pcm = AESGCM(settings.voice_key_bytes() if key is None else key).decrypt(iv, ciphertext, aad)
    validate_pcm(pcm, audio_codec)
    if not hmac.compare_digest(hashlib.sha256(pcm).hexdigest(), sha256_hash):
        raise ValueError("Voice checksum mismatch")
    return pcm


def wav_header(pcm_bytes: int, sample_rate: int) -> bytes:
    if sample_rate not in {16000, 24000} or pcm_bytes < 0 or pcm_bytes % 2 or pcm_bytes > 1440000:
        raise ValueError("Invalid WAV PCM parameters")
    return struct.pack("<4sI4s4sIHHIIHH4sI", b"RIFF", pcm_bytes + 36, b"WAVE", b"fmt ",
                       16, 1, 1, sample_rate, sample_rate * 2, 2, 16, b"data", pcm_bytes)


def stream_voice_wav(ciphertext: bytes, *, chunk_size: int = 65536, **metadata) -> Iterator[bytes]:
    if not 1 <= chunk_size <= 1048576:
        raise ValueError("Invalid stream chunk size")
    pcm = decrypt_voice(ciphertext, **metadata)
    yield wav_header(len(pcm), PROFILES[metadata.get("audio_codec", "pcm_24k")][0])
    for start in range(0, len(pcm), chunk_size):
        yield pcm[start:start + chunk_size]
