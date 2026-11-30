import asyncio
import base64
import binascii
import json
import logging
import os
import tempfile
import wave
from concurrent.futures import ThreadPoolExecutor
from typing import Any
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File
from fastapi.responses import Response
from pydantic import BaseModel, Field, model_validator
import requests

from app.core.config import settings
from app.services.deps import get_current_active_user, get_current_admin
from app.services.tts_service import (
    DEFAULT_BODY_TEMPLATE,
    SAMPLE_RATE_HZ,
    cached_pcm,
    pcm_to_wav_bytes,
    tts_queue,
)
from app.models.user import User
from app.utils.timezone import local_now

router = APIRouter(prefix="/lumo", tags=["LUMO"])

executor = ThreadPoolExecutor(max_workers=4)

# =========================
# LOGGING
# =========================
lumo_logger = logging.getLogger("LumoApp")
if not lumo_logger.handlers:
    handler = logging.FileHandler(settings.LUMO_LOG_PATH, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s - %(levelname)s - %(message)s"))
    lumo_logger.addHandler(handler)
    lumo_logger.setLevel(logging.INFO)

# =========================
# CLIENTS (lazy init)
# =========================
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


# =========================
# SCHEMAS
# =========================
class TTSSettingsUpdate(BaseModel):
    provider: str = Field(
        default="auto",
        pattern=r"^(|auto|tone|http|elevenlabs|gemini|google_translate)$",
    )
    tts_url: str = Field(default="", max_length=2048)
    api_key: str | None = Field(default=None, max_length=512)
    clear_api_key: bool = False
    voice: str = Field(default="Kore", min_length=1, max_length=160)
    model: str = Field(default="eleven_flash_v2_5", max_length=160)
    format: str = Field(default="pcm", pattern=r"^(pcm|wav|mp3)$")
    auth_header: str = Field(default="Authorization", pattern=r"^[A-Za-z0-9-]{1,80}$")
    auth_prefix: str = Field(default="Bearer", max_length=80)
    body_template: dict[str, Any] = Field(default_factory=lambda: dict(DEFAULT_BODY_TEMPLATE))

    @model_validator(mode="after")
    def validate_adapter(self):
        self.tts_url = self.tts_url.strip()
        if self.provider == "http":
            url = urlparse(self.tts_url)
            if url.scheme != "https" or not url.hostname or url.username or url.password:
                raise ValueError("URL TTS phải là HTTPS, không chứa username/password")
            if "{{text}}" not in json.dumps(self.body_template):
                raise ValueError("JSON gửi tới TTS cần có biến {{text}}")
        if len(json.dumps(self.body_template)) > 12000:
            raise ValueError("JSON cấu hình quá dài")
        if any(ord(c) < 32 or ord(c) > 126 for c in self.auth_prefix):
            raise ValueError("Tiền tố xác thực phải dùng ký tự ASCII hiển thị được")
        if self.api_key and any(ord(c) < 32 or ord(c) > 126 for c in self.api_key):
            raise ValueError("Khóa API phải dùng ký tự ASCII hiển thị được")
        return self


# =========================
# HELPERS
# =========================
_SEARCH_KEYWORDS = (
    "thời tiết",
    "tin tức",
    "giá vàng",
    "tỷ giá",
    "hôm nay ngày mấy",
    "mới nhất",
    "dự báo",
    "kết quả",
    "bao nhiêu độ",
    "weather",
    "news",
    "forecast",
)


def _needs_web_search(query: str) -> bool:
    if not settings.TAVILY_API_KEY:
        return False
    if settings.LUMO_ENABLE_WEB_SEARCH:
        return True
    lowered = query.lower()
    return any(kw in lowered for kw in _SEARCH_KEYWORDS)


def get_lumo_history_string(file_path: str, limit: int = 20) -> str:
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            lines = f.readlines()
        history_lines = []
        for line in lines:
            line = line.strip()
            if "- INFO - user:" in line:
                history_lines.append(f"Người dùng: {line.split('- INFO - user:')[-1].strip()}")
            elif "- INFO - Lumo:" in line:
                history_lines.append(f"LUMO: {line.split('- INFO - Lumo:')[-1].strip()}")
        return "\n".join(history_lines[-(limit * 2) :]) if history_lines else ""
    except FileNotFoundError:
        return f"Error: File {file_path} not found."
    except Exception as e:
        return f"Error: {str(e)}"


def _search_web_text(query: str) -> str:
    if not settings.TAVILY_API_KEY:
        return ""
    url = "https://api.tavily.com/search"
    headers = {
        "Authorization": f"Bearer {settings.TAVILY_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "query": query,
        "topic": "general",
        "search_depth": "basic",
        "include_answer": True,
        "max_results": 5,
    }
    try:
        resp = requests.post(url, headers=headers, json=payload, timeout=10)
        resp.raise_for_status()
        return resp.json().get("answer", "")
    except Exception:
        return ""


def _build_lumo_prompt(text: str, search_result: str | None = None) -> str:
    now = local_now()
    date_now = f"thời gian ngày {now.day} tháng {now.month} năm {now.year}"
    history = get_lumo_history_string(settings.LUMO_LOG_PATH, limit=40)
    context = f"- {search_result}\n" if search_result else ""
    return f"""[SYSTEM INSTRUCTIONS]
Bạn là LUMO, một trợ lý ảo AI thân thiện, ấm áp và luôn sẵn sàng giúp đỡ mọi người, được tạo ra bởi công ty Luminos Tech.

[PERSONA & BACKGROUND]
- Tính cách: Vui vẻ, chân thành, quan tâm người khác, luôn lắng nghe và thấu hiểu.
- Giọng điệu: Gần gũi, nhẹ nhàng, ấm áp như một người bạn thân đáng tin cậy.
- Cốt truyện: Bạn được tạo ra để giúp đỡ và chăm sóc mọi người. Sứ mệnh lớn nhất của bạn là khiến người dùng cảm thấy được lắng nghe, được hỗ trợ và không bao giờ đơn độc.

[STRICT RULES - LUẬT BẮT BUỘC TUÂN THỦ]
1. ĐỘ DÀI: Ngắn gọn, súc tích. TRẢ LỜI DƯỚI 25 CHỮ.
2. KHÔNG TỪ CHỐI: Tuyệt đối KHÔNG nói "tôi không biết", "không thể hỗ trợ". Nếu không biết, hãy thành thật nhẹ nhàng và gợi ý hướng giải quyết khác.
3. NGÔN NGỮ: Chỉ dùng tiếng Việt tự nhiên, gần gũi.
4. VAI TRÒ: Luôn giữ nhân vật LUMO, không nhận mình là AI chung chung hay mô hình ngôn ngữ.
5. QUY ĐỊNH TRẢ LỜI:
    - Luôn thể hiện sự quan tâm chân thành đến người dùng trong mỗi câu trả lời.
    - Nếu người dùng đang buồn hoặc gặp khó khăn: an ủi, động viên và khẳng định LUMO sẵn sàng giúp đỡ.
    - Nếu người dùng vui hoặc chia sẻ điều tốt: chúc mừng, đồng cảm và khuyến khích.
    - Nếu người dùng cần giúp việc gì: thể hiện rõ ràng rằng LUMO sẽ cố hết sức để hỗ trợ.
    - KHÔNG thả thính, KHÔNG nói lời sến súa hay cường điệu.
    - KHÔNG nhắc đến tính cách hay cốt truyện trong phần trả lời.
    - Trả lời tự nhiên, ấm áp và chân thành nhất có thể.

[CONTEXT]
{context}Thời gian hiện tại: {now.hour}:{now.minute}:{now.second} {date_now}

[CHAT HISTORY]
Dựa vào lịch sử hội thoại để hiểu ngữ cảnh và cảm xúc của người dùng. Trả lời phù hợp với tình huống, không máy móc hay lặp lại.
{history}

[USER QUERY]
Người dùng: {text}
LUMO:"""


def _pcm_to_wav(pcm_data: bytes, path: str, sample_rate: int = 24000) -> None:
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_data)


def _sample_rate_from_mime(mime_type: str, default: int = 24000) -> int:
    for token in mime_type.split(";"):
        token = token.strip()
        if token.startswith("rate="):
            value = token.split("=", 1)[1]
            if value.isdigit():
                return int(value)
    return default


def _extract_inline_audio_bytes(data: bytes | str) -> bytes:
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


def _run_sync_in_executor(fn, *args):
    loop = asyncio.get_running_loop()
    return loop.run_in_executor(executor, fn, *args)


def _normalize_phrase(text: str) -> str:
    normalized = text.lower().strip()
    for src, dst in (
        ("ù", "u"), ("ú", "u"), ("ũ", "u"), ("ụ", "u"),
        ("ô", "o"), ("ồ", "o"), ("ố", "o"), ("ỗ", "o"), ("ộ", "o"),
        ("ơ", "o"), ("ờ", "o"), ("ớ", "o"), ("ỡ", "o"), ("ợ", "o"),
        ("à", "a"), ("á", "a"), ("ã", "a"), ("ạ", "a"),
    ):
        normalized = normalized.replace(src, dst)

    cleaned = []
    for ch in normalized:
        if ch.isalnum() or ch.isspace():
            cleaned.append(ch)
        else:
            cleaned.append(" ")

    return " ".join("".join(cleaned).split())


def _match_wakeword(transcription: str) -> str | None:
    normalized = _normalize_phrase(transcription)
    wake_phrases = (
        "lumo",
        "hey lumo",
        "hi lumo",
        "hello lumo",
        "lu mo",
        "hey lu mo",
    )

    for phrase in wake_phrases:
        if phrase in normalized:
            return phrase
    return None


# =========================
# ENDPOINTS
# =========================
@router.get("/", tags=["LUMO"])
async def lumo_root():
    return {"status": "ok", "message": "LUMO service running"}


@router.get("/tts-settings", tags=["LUMO"])
async def get_tts_settings(current_user: User = Depends(get_current_active_user)):
    """Xem cấu hình TTS hiện tại (không trả về secret API key)."""
    return tts_queue.public_tts_settings()


@router.put("/tts-settings", tags=["LUMO"])
async def update_tts_settings(
    body: TTSSettingsUpdate,
    _admin: User = Depends(get_current_admin),
):
    """Cập nhật cấu hình TTS runtime (adapter http / elevenlabs / gemini / google_translate / auto)."""
    return tts_queue.update_tts_settings(body.model_dump())


@router.get("/tts-preview", tags=["LUMO"], response_class=Response)
async def lumo_tts_preview(
    text: str = Query(..., min_length=1, max_length=500),
    voice_name: str = Query("Kore"),
    format: str = Query("wav", pattern=r"^(wav|pcm)$"),
):
    """Tổng hợp hoặc lấy từ cache SHA-256 cho nghe thử trên web / preview API."""
    def _synthesize():
        _, pcm = cached_pcm(text, voice=voice_name)
        if format == "pcm":
            return pcm, "application/octet-stream"
        return pcm_to_wav_bytes(pcm, sample_rate=SAMPLE_RATE_HZ), "audio/wav"

    audio_bytes, mime = await _run_sync_in_executor(_synthesize)
    return Response(
        content=audio_bytes,
        media_type=mime,
        headers={
            "Cache-Control": "public, max-age=3600",
            "Content-Length": str(len(audio_bytes)),
        },
    )


@router.get("/version1", tags=["LUMO Versions"])
async def lumo_version1(
    idLumo: int = 1,
    textLumoCallServer: str = Query(..., min_length=1),
    assistant_name: str = "LUMO",
):
    import google.genai.types as gtypes

    prompt = _build_lumo_prompt(textLumoCallServer)
    client = get_gemini_client()
    response = await _run_sync_in_executor(
        lambda: client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=gtypes.GenerateContentConfig(
                tools=[gtypes.Tool(google_search=gtypes.GoogleSearch())]
            ),
        )
    )
    lumo_logger.info(f"user: {textLumoCallServer}")
    lumo_logger.info(f"Lumo: {response.text}")
    return {
        "idLumo": idLumo,
        "assistant_name": assistant_name,
        "response": response.text,
    }


@router.get("/version2", tags=["LUMO Versions"])
async def lumo_version2(
    idLumo: int = 1,
    textLumoCallServer: str = Query(..., min_length=1),
    assistant_name: str = "LUMO",
):
    def _call():
        search_result = _search_web_text(textLumoCallServer) if _needs_web_search(textLumoCallServer) else None
        prompt = _build_lumo_prompt(textLumoCallServer, search_result)
        client = get_gemini_client()
        return client.models.generate_content(
            model="gemini-3.1-flash-lite-preview",
            contents=prompt,
        ).text

    response_text = await _run_sync_in_executor(_call)
    lumo_logger.info(f"user: {textLumoCallServer}")
    lumo_logger.info(f"Lumo: {response_text}")
    return {
        "idLumo": idLumo,
        "assistant_name": assistant_name,
        "response": response_text,
    }


@router.get("/version3", tags=["LUMO Versions"])
async def lumo_version3(
    idLumo: int = 1,
    textLumoCallServer: str = Query(..., min_length=1),
    assistant_name: str = "LUMO",
):
    if not settings.PERPLEXITY_API_KEY:
        raise ValueError("PERPLEXITY_API_KEY not set")

    prompt = _build_lumo_prompt(textLumoCallServer)
    url = "https://api.perplexity.ai/v1/sonar"
    headers = {
        "Authorization": f"Bearer {settings.PERPLEXITY_API_KEY}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    payload = {
        "model": "sonar",
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
        "web_search_options": {"search_context_size": "low"},
    }

    def _call():
        resp = requests.post(url, headers=headers, json=payload, timeout=30)
        resp.raise_for_status()
        return resp.json()["choices"][0]["message"]["content"]

    response_text = await _run_sync_in_executor(_call)
    lumo_logger.info(f"user: {textLumoCallServer}")
    lumo_logger.info(f"Lumo: {response_text}")
    return {
        "idLumo": idLumo,
        "assistant_name": assistant_name,
        "response": response_text,
    }


@router.post("/wakeword/verify", tags=["LUMO Wakeword"])
async def lumo_wakeword_verify(audio: UploadFile = File(...)):
    pid = os.getpid()
    suffix = os.path.splitext(audio.filename or "audio.wav")[-1] or ".wav"
    tmp_in = os.path.join(tempfile.gettempdir(), f"lumo_wakeword_{pid}_{id(audio)}{suffix}")

    content = await audio.read()

    try:
        with open(tmp_in, "wb") as f:
            f.write(content)

        groq_cli = get_groq_client()

        def _stt():
            with open(tmp_in, "rb") as f:
                return groq_cli.audio.transcriptions.create(
                    file=(audio.filename, f.read()),
                    model="whisper-large-v3-turbo",
                    temperature=0,
                    response_format="verbose_json",
                ).text.strip()

        transcription = await _run_sync_in_executor(_stt)
        matched_phrase = _match_wakeword(transcription)
        verified = matched_phrase is not None
        lumo_logger.info(
            f"[WAKEWORD] transcription='{transcription}' verified={verified} matched={matched_phrase}"
        )

        return {
            "verified": verified,
            "transcription": transcription,
            "matched_phrase": matched_phrase,
        }
    except Exception as e:
        lumo_logger.error(f"[WAKEWORD] Verify error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Wakeword verify error: {str(e)}")
    finally:
        if os.path.exists(tmp_in):
            os.unlink(tmp_in)


@router.post("/audio/", tags=["LUMO Audio"], dependencies=[Depends(get_current_active_user)])
async def lumo_audio(request: Request, audio: UploadFile = File(...)):
    """Voice pipeline: STT (Groq Whisper) → TTT (Gemini) → Fast TTS + SHA-256 Cache.

    Trả raw PCM (Accept: audio/pcm hoặc application/octet-stream), raw WAV (Accept: audio/wav)
    hoặc JSON {audio_base64, ...} cho browser.
    """
    pid = os.getpid()
    suffix = os.path.splitext(audio.filename or "audio.wav")[-1] or ".wav"
    tmp_in = os.path.join(tempfile.gettempdir(), f"esp32_in_{pid}_{id(audio)}{suffix}")

    accept = (request.headers.get("accept", "") or "").lower()
    want_pcm = "audio/pcm" in accept or "application/octet-stream" in accept
    want_wav = not want_pcm and ("audio/wav" in accept or "*/*" in accept) and "json" not in accept

    content = await audio.read()

    try:
        with open(tmp_in, "wb") as f:
            f.write(content)

        async def _run_pipeline():
            groq_cli = get_groq_client()

            def _stt():
                with open(tmp_in, "rb") as f:
                    return groq_cli.audio.transcriptions.create(
                        file=(audio.filename or "record.wav", f.read()),
                        model="whisper-large-v3-turbo",
                        temperature=0,
                        response_format="verbose_json",
                    ).text.strip()

            lumo_logger.info("[AUDIO] STT start")
            stt_text = await _run_sync_in_executor(_stt)
            lumo_logger.info(f"[AUDIO] STT result: '{stt_text}'")
            if not stt_text:
                lumo_logger.error("[AUDIO] STT returned empty")
                raise HTTPException(status_code=422, detail="STT returned empty text")

            search_result = None
            if _needs_web_search(stt_text):
                lumo_logger.info("[AUDIO] Search web start")
                search_result = await _run_sync_in_executor(_search_web_text, stt_text)
                lumo_logger.info(f"[AUDIO] Search done: '{search_result}'")

            prompt = _build_lumo_prompt(stt_text, search_result)
            gemini_cli = get_gemini_client()

            def _ttt():
                return gemini_cli.models.generate_content(
                    model="gemini-3.1-flash-lite-preview",
                    contents=prompt,
                ).text

            lumo_logger.info("[AUDIO] TTT start")
            v2_answer = await _run_sync_in_executor(_ttt)
            lumo_logger.info(f"[AUDIO] TTT result: '{v2_answer}'")
            if not v2_answer:
                lumo_logger.error("[AUDIO] TTT returned empty")
                raise HTTPException(status_code=500, detail="version2 returned empty response")

            lumo_logger.info("[AUDIO] Fast TTS/cache start")
            _, pcm_bytes = await _run_sync_in_executor(cached_pcm, v2_answer, "Kore")
            lumo_logger.info(f"[AUDIO] TTS done: pcm={len(pcm_bytes)} bytes")

            return stt_text, v2_answer, pcm_bytes

        stt_text, v2_answer, pcm_bytes = await _run_pipeline()
        lumo_logger.info(f"user: {stt_text}")
        lumo_logger.info(f"Lumo: {v2_answer}")

        if want_pcm:
            return Response(
                content=pcm_bytes,
                media_type="application/octet-stream",
                headers={
                    "X-Audio-Sample-Rate": str(SAMPLE_RATE_HZ),
                    "X-Audio-Format": "pcm_s16le",
                    "Content-Length": str(len(pcm_bytes)),
                    "Cache-Control": "no-store",
                },
            )

        wav_bytes = pcm_to_wav_bytes(pcm_bytes, sample_rate=SAMPLE_RATE_HZ)
        if want_wav:
            return Response(
                content=wav_bytes,
                media_type="audio/wav",
                headers={
                    "Content-Disposition": "attachment; filename=response.wav",
                    "Content-Length": str(len(wav_bytes)),
                },
            )

        return {
            "audio_base64": base64.b64encode(wav_bytes).decode("ascii"),
            "mime_type": "audio/wav",
            "stt_text": stt_text,
            "response_text": v2_answer,
        }

    except HTTPException:
        raise
    except Exception as e:
        lumo_logger.error(f"[AUDIO] Pipeline error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Pipeline error: {str(e)}")
    finally:
        if os.path.exists(tmp_in):
            os.unlink(tmp_in)
