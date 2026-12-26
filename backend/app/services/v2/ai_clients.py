"""Lazy-initialized third-party AI SDK clients and v2 voice AI pipeline."""
from __future__ import annotations

import logging
import threading

from app.core.config import settings
from app.services.tts_service import synthesize_pcm
from app.services.v2.ai_memory import ai_memory

logger = logging.getLogger(__name__)
_CLIENT_LOCK = threading.Lock()
_client_gemini = None
_client_groq = None
_LUMO_SYSTEM_INSTRUCTION = (
    "Bạn là LUMO, trợ lý gia đình ấm áp. Trả lời ngắn gọn dưới 25 chữ bằng tiếng Việt."
)


class EmptySttError(ValueError):
    """Raised when audio transcription returns empty text."""


class AiProviderError(RuntimeError):
    """Raised when an upstream STT/LLM/TTS provider is unavailable or misconfigured."""


def get_gemini_client():
    global _client_gemini
    with _CLIENT_LOCK:
        if _client_gemini is None:
            if not settings.GEMINI_API_KEY:
                raise AiProviderError("GEMINI_API_KEY not set")
            from google import genai
            from google.genai import types

            _client_gemini = genai.Client(
                api_key=settings.GEMINI_API_KEY,
                http_options=types.HttpOptions(timeout=15000),
            )
        return _client_gemini


def get_groq_client():
    global _client_groq
    with _CLIENT_LOCK:
        if _client_groq is None:
            if not settings.GROQ_API_KEY:
                raise AiProviderError("GROQ_API_KEY not set")
            from groq import Groq

            _client_groq = Groq(api_key=settings.GROQ_API_KEY, timeout=15.0)
        return _client_groq


def run_voice_llm_pipeline(raw_audio: bytes, *, household_id: int | None, hub_id: int) -> tuple[str, str, bytes]:
    """Isolated STT -> LLM -> TTS pipeline using bounded conversation memory."""
    try:
        stt_resp = get_groq_client().audio.transcriptions.create(
            file=("record.wav", raw_audio),
            model="whisper-large-v3-turbo",
            temperature=0,
            response_format="verbose_json",
        )
    except AiProviderError:
        raise
    except Exception as exc:
        logger.warning("Groq STT request failed: %s", type(exc).__name__)
        raise AiProviderError("STT_UNAVAILABLE") from exc

    stt_text = (getattr(stt_resp, "text", None) or "").strip()
    if not stt_text:
        raise EmptySttError("EMPTY_STT")

    history = ai_memory.format_history(household_id, hub_id)
    user_turn = f"[LỊCH SỬ]\n{history}\n[CÂU HỎI]\n{stt_text}" if history else stt_text
    try:
        from google.genai import types

        llm_resp = get_gemini_client().models.generate_content(
            model="gemini-3.1-flash-lite-preview",
            contents=user_turn,
            config=types.GenerateContentConfig(system_instruction=_LUMO_SYSTEM_INSTRUCTION),
        )
    except AiProviderError:
        raise
    except Exception as exc:
        logger.warning("Gemini LLM request failed: %s", type(exc).__name__)
        raise AiProviderError("LLM_UNAVAILABLE") from exc

    resp_text = (getattr(llm_resp, "text", None) or "").strip()
    if not resp_text:
        raise AiProviderError("EMPTY_LLM")
    try:
        pcm_bytes = synthesize_pcm(resp_text, voice="Kore")
    except Exception as exc:
        logger.warning("TTS synthesis failed in voice pipeline: %s", type(exc).__name__)
        raise AiProviderError("TTS_UNAVAILABLE") from exc
    return stt_text, resp_text, pcm_bytes
