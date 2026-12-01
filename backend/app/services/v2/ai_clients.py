"""Lazy-initialized third-party AI SDK clients and v2 voice AI pipeline."""
from __future__ import annotations

from app.core.config import settings
from app.services.tts_service import synthesize_pcm
from app.services.v2.ai_memory import ai_memory

_client_gemini = None
_client_groq = None


def get_gemini_client():
    global _client_gemini
    if _client_gemini is None:
        if not settings.GEMINI_API_KEY:
            raise ValueError("GEMINI_API_KEY not set")
        from google import genai

        _client_gemini = genai.Client(api_key=settings.GEMINI_API_KEY)
    return _client_gemini


def get_groq_client():
    global _client_groq
    if _client_groq is None:
        if not settings.GROQ_API_KEY:
            raise ValueError("GROQ_API_KEY not set")
        from groq import Groq

        _client_groq = Groq(api_key=settings.GROQ_API_KEY)
    return _client_groq


def run_voice_llm_pipeline(raw_audio: bytes, *, household_id: int | None, hub_id: int) -> tuple[str, str, bytes]:
    """Isolated STT -> LLM -> TTS pipeline using per-hub RAM memory (no system.log)."""
    stt_text = get_groq_client().audio.transcriptions.create(
        file=("record.wav", raw_audio), model="whisper-large-v3-turbo", temperature=0, response_format="verbose_json"
    ).text.strip()
    if not stt_text:
        raise ValueError("EMPTY_STT")
    history = ai_memory.format_history(household_id, hub_id)
    prompt = (
        "Bạn là LUMO, trợ lý gia đình ấm áp. Trả lời ngắn gọn dưới 25 chữ bằng tiếng Việt.\n"
        f"[LỊCH SỬ]\n{history}\n[CÂU HỎI]\n{stt_text}\nLUMO:"
    )
    resp_text = (
        getattr(
            get_gemini_client().models.generate_content(
                model="gemini-3.1-flash-lite-preview", contents=prompt
            ),
            "text",
            None,
        )
        or ""
    ).strip()
    if not resp_text:
        raise ValueError("EMPTY_LLM")
    pcm_bytes = synthesize_pcm(resp_text, voice="Kore")
    return stt_text, resp_text, pcm_bytes
