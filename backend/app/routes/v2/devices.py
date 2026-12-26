"""Device claiming, settings, speak-now, bands, /time, /lumo/telemetry, and /lumo/audio."""
from __future__ import annotations

import asyncio
import json
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import Field
from sqlalchemy import case, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security_v2 import verify_and_lazy_rehash
from app.crud.v2.care import record_checkin
from app.crud.v2.household import require_household_access
from app.crud.v2.session_audit import append_audit
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import Household, HouseholdMember, LumoBand, LumoHub, VoiceMessage
from app.routes.v2._deps import (
    V2ApiError,
    claim_fail_limiter,
    client_ip,
    get_current_v2_user,
    hub_audio_limiter,
    require_household_access_or_403,
    require_member_or_403,
    self_test_limiter,
    speak_now_limiter,
    time_limiter,
    verify_hub_hmac,
)
from app.routes.v2._hub_helpers import apply_hub_telemetry, build_sync_config, build_telemetry_snapshot, clear_hub_household_data, is_quiet_hours_active, resolve_band_elder_id, serialize_checkin_summary, sync_hub_released
from app.schemas.v2.device import BandPatch, BandPair, HubClaim, HubSettingsPatch, SpeakNow
from app.services.tts_service import SAMPLE_RATE_HZ, pcm_to_wav_bytes, synthesize_pcm
from app.services.v2.ai_clients import AiProviderError, EmptySttError, run_voice_llm_pipeline
from app.services.v2.ai_memory import ai_memory
from app.services.v2.push_payloads import IncidentAlert
from app.services.v2.voice_media import VALID_SLOTS, pcm_24k_for_stream
from app.services.v2.web_push import notify_incident_channels
from app.services.v2.tts_jobs import hub_tts_scope
from app.services.v2.ws_manager_v2 import v2_tts_jobs, ws_manager_v2

router = APIRouter(tags=["v2-devices"])

MAX_HUB_AUDIO_BYTES = 1024 * 1024
HUB_AUDIO_MAX_PER_MIN = 10
HUB_DAILY_AI_QUOTA = 100
HOUSEHOLD_TTS_MAX_PER_MIN = 6


def run_v2_audio_pipeline(raw_audio: bytes, *, household_id: int | None, hub_id: int) -> tuple[str, str, bytes]:
    """Isolated STT -> LLM -> TTS pipeline using per-hub RAM memory (no system.log)."""
    return run_voice_llm_pipeline(raw_audio, household_id=household_id, hub_id=hub_id)


def _owned_hub(db: Session, hub_id: int, user_id: int, *, level: str = "care", lock: bool = False) -> LumoHub:
    hub = db.get(LumoHub, hub_id, with_for_update=(lock or level == "owner"))
    if hub is None or hub.household_id is None:
        raise V2ApiError(404, "HUB_NOT_FOUND", "Không tìm thấy thiết bị.")
    try:
        require_household_access(db, hub.household_id, user_id, level="read")
    except PermissionError as exc:
        raise V2ApiError(404, "HUB_NOT_FOUND", "Không tìm thấy thiết bị.") from exc
    require_household_access_or_403(db, hub.household_id, user_id, level=level, lock=lock)
    return hub


async def _broadcast_telemetry(db: Session, hub: LumoHub) -> None:
    if (ev := build_telemetry_snapshot(db, hub)) is not None:
        await ws_manager_v2.broadcast_household(hub.household_id, ev)


@router.get("/time")
def get_server_time(request: Request):
    if not time_limiter.allow(f"time:{client_ip(request)}", 60, 60.0):
        raise V2ApiError(429, "RATE_LIMITED", "Quá nhiều yêu cầu đồng bộ thời gian.")
    return {"unix_ts": int(time.time())}


@router.post("/hubs/claim")
async def claim_hub(body: HubClaim, request: Request, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    db.scalar(select(Household.id).where(Household.id == body.household_id).with_for_update())
    require_household_access_or_403(db, body.household_id, user.id, level="owner", lock=True)
    if db.scalar(select(LumoHub.id).where(LumoHub.household_id == body.household_id).limit(1)) is not None:
        raise V2ApiError(409, "HOUSEHOLD_ALREADY_HAS_HUB", "Hộ gia đình này đã có thiết bị Hub.")
    user_rl, ip_rl = f"claim:u:{user.id}", f"claim:ip:{client_ip(request)}"
    if not claim_fail_limiter.allow(user_rl, 5, 900.0, record=False) or not claim_fail_limiter.allow(ip_rl, 10, 900.0, record=False):
        raise V2ApiError(429, "RATE_LIMITED", "Thử ghép nối quá nhiều lần, vui lòng đợi 15 phút.")
    hub = db.scalar(select(LumoHub).where(LumoHub.serial_code == body.serial_code.strip()).with_for_update())
    if hub is None or hub.household_id is not None:
        claim_fail_limiter.allow(user_rl, 5, 900.0, record=True)
        claim_fail_limiter.allow(ip_rl, 10, 900.0, record=True)
        if hub is None: raise V2ApiError(404, "HUB_NOT_FOUND", "Không tìm thấy thiết bị với mã serial này.")
        raise V2ApiError(409, "HUB_ALREADY_CLAIMED", "Thiết bị đã được ghép nối với hộ gia đình khác.")
    ok, new_pin_hash = await asyncio.to_thread(verify_and_lazy_rehash, body.claim_pin, hub.claim_pin_hash)
    if not ok:
        claim_fail_limiter.allow(user_rl, 5, 900.0, record=True)
        claim_fail_limiter.allow(ip_rl, 10, 900.0, record=True)
        append_audit(db, "HUB_CLAIM_PIN_INVALID", actor_user_id=user.id, household_id=body.household_id, hub_id=hub.id)
        db.commit()
        raise V2ApiError(403, "INVALID_CLAIM_PIN", "Mã PIN ghép nối thiết bị không đúng.")
    if new_pin_hash:
        hub.claim_pin_hash = new_pin_hash
    clear_hub_household_data(db, hub)
    hub.household_id = body.household_id
    hub.claimed_at = datetime.now(timezone.utc)
    append_audit(db, "HUB_CLAIMED", actor_user_id=user.id, household_id=body.household_id, hub_id=hub.id)
    sync_msg = build_sync_config(db, hub)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise V2ApiError(409, "HOUSEHOLD_ALREADY_HAS_HUB", "Hộ gia đình này đã có thiết bị Hub.") from exc
    await ws_manager_v2.update_hub_household_async(hub.id, hub.household_id)
    await ws_manager_v2.send_to_hub(hub.id, sync_msg)
    await ws_manager_v2.send_to_hub(hub.id, {"type": "sync_voices"})
    await _broadcast_telemetry(db, hub)
    return {"id": hub.id, "serial_code": hub.serial_code, "household_id": hub.household_id}


@router.post("/hubs/{hub_id}/unclaim")
async def unclaim_hub(hub_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    hub = db.scalar(select(LumoHub).where(LumoHub.id == hub_id).with_for_update())
    if hub is None or hub.household_id is None:
        raise V2ApiError(404, "HUB_NOT_FOUND", "Không tìm thấy thiết bị trong hộ gia đình.")
    old_hh = hub.household_id
    try:
        require_household_access(db, old_hh, user.id, level="read")
    except PermissionError as exc:
        raise V2ApiError(404, "HUB_NOT_FOUND", "Không tìm thấy thiết bị trong hộ gia đình.") from exc
    require_household_access_or_403(db, old_hh, user.id, level="owner", lock=True)
    clear_hub_household_data(db, hub)
    hub.household_id, hub.claimed_at = None, None
    sync_msg = build_sync_config(db, hub)
    append_audit(db, "HUB_UNCLAIMED", actor_user_id=user.id, household_id=old_hh, hub_id=hub.id)
    db.commit()
    await sync_hub_released(hub_id, old_hh, sync_msg)
    return {"status": "unclaimed"}


@router.patch("/hubs/{hub_id}/settings")
async def patch_hub_settings(hub_id: int, body: HubSettingsPatch, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    hub = _owned_hub(db, hub_id, user.id, level="owner", lock=True)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(hub, field, value)
    sync_msg = build_sync_config(db, hub)
    db.commit()
    await ws_manager_v2.send_to_hub(hub.id, sync_msg)
    await _broadcast_telemetry(db, hub)
    return {"id": hub.id, "speaker_volume": hub.speaker_volume, "led_brightness": hub.led_brightness, "grace_period_sec": hub.grace_period_sec}


@router.post("/hubs/{hub_id}/speak-now")
async def speak_now(hub_id: int, body: SpeakNow, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    hub = _owned_hub(db, hub_id, user.id)
    household = db.get(Household, hub.household_id)
    if household is not None and not body.override_quiet_hours and is_quiet_hours_active(household):
        raise V2ApiError(409, "QUIET_HOURS_ACTIVE", "Hiện đang trong giờ yên tĩnh ban đêm.")
    household_id = hub.household_id
    if body.mode == "voice_slot":
        require_member_or_403(db, household_id, user.id)
        if not speak_now_limiter.allow(f"voice_slot:{household_id}", 20, 60.0):
            raise V2ApiError(429, "RATE_LIMITED", "Nhà mình vừa phát nhiều lời nhắn. Vui lòng thử lại sau.")
        msg = db.get(VoiceMessage, body.voice_message_id)
        if msg is None or msg.household_id != household_id:
            raise V2ApiError(404, "VOICE_NOT_FOUND", "Không tìm thấy lời nhắn gia đình.")
        if msg.slot_key in VALID_SLOTS:
            sent = await ws_manager_v2.send_to_hub(hub.id, {"type": "play_voice_slot", "slot_key": msg.slot_key, "volume": hub.speaker_volume})
            return {"status": "sent" if sent else "queued", "slot_key": msg.slot_key}
        scope = hub_tts_scope(hub.id, hub.claimed_at)
        pcm_bytes = await asyncio.to_thread(pcm_24k_for_stream, msg)
        db.refresh(hub)
        if hub.household_id != household_id or hub_tts_scope(hub.id, hub.claimed_at) != scope:
            raise V2ApiError(409, "HUB_ASSIGNMENT_CHANGED", "Thiết bị đã đổi hộ gia đình. Vui lòng tải lại.")
        job_id = await asyncio.to_thread(v2_tts_jobs.put, scope, pcm_bytes)
        if not job_id:
            raise V2ApiError(503, "TTS_UNAVAILABLE", "Chưa thể phát bản thu này. Vui lòng thử lại.")
        payload = {"type": "speak", "job_id": job_id, "audio_path": f"/api/v2/device/tts/{job_id}", "sample_rate": SAMPLE_RATE_HZ, "volume": hub.speaker_volume}
        sent = await ws_manager_v2.send_to_hub(hub.id, payload)
        return {"status": "sent" if sent else "queued", "slot_key": msg.slot_key, "job_id": job_id}
    if not speak_now_limiter.allow(f"household:{household_id}", HOUSEHOLD_TTS_MAX_PER_MIN, 60.0):
        raise V2ApiError(429, "RATE_LIMITED", "Nhà mình vừa gửi nhiều lời nhắn. Vui lòng thử lại sau.")
    scope = hub_tts_scope(hub.id, hub.claimed_at)
    pcm_bytes = await asyncio.to_thread(synthesize_pcm, body.text or "", "Kore")
    db.refresh(hub)
    if hub.household_id != household_id or hub_tts_scope(hub.id, hub.claimed_at) != scope:
        raise V2ApiError(409, "HUB_ASSIGNMENT_CHANGED", "Thiết bị đã đổi hộ gia đình. Vui lòng tải lại.")
    job_id = await asyncio.to_thread(v2_tts_jobs.put, scope, pcm_bytes)
    if not job_id:
        raise V2ApiError(503, "TTS_UNAVAILABLE", "Chưa thể gửi bản phát thoại. Vui lòng thử lại.")
    payload = {"type": "speak", "job_id": job_id, "audio_path": f"/api/v2/device/tts/{job_id}", "sample_rate": SAMPLE_RATE_HZ, "volume": hub.speaker_volume}
    sent = await ws_manager_v2.send_to_hub(hub.id, payload)
    return {"status": "sent" if sent else "queued", "job_id": job_id, "audio_path": payload["audio_path"]}


@router.post("/hubs/{hub_id}/self-test")
async def self_test_hub(hub_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    hub = _owned_hub(db, hub_id, user.id)
    if not self_test_limiter.allow(f"self_test:{hub.id}", 10, 60.0):
        raise V2ApiError(429, "RATE_LIMITED", "Thử kiểm tra thiết bị quá nhiều lần, vui lòng đợi một lát.")
    if not await ws_manager_v2.send_to_hub(hub.id, {"type": "self_test"}):
        raise V2ApiError(409, "HUB_OFFLINE", "Thiết bị đang ngoại tuyến.")
    return {"status": "sent"}


@router.post("/hubs/{hub_id}/bands", status_code=status.HTTP_201_CREATED)
async def pair_band(hub_id: int, body: BandPair, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    hub = _owned_hub(db, hub_id, user.id, level="owner", lock=True)
    mac = body.ble_mac.upper()
    if db.scalar(select(LumoBand.id).where(LumoBand.ble_mac == mac)) is not None:
        raise V2ApiError(409, "BAND_ALREADY_PAIRED", "Vòng đeo đã được ghép nối trước đó.")
    if db.scalar(select(LumoBand.id).where(LumoBand.hub_id == hub.id, LumoBand.slot_index == body.slot_index)) is not None:
        raise V2ApiError(409, "BAND_SLOT_OCCUPIED", "Vị trí vòng đeo này đã có thiết bị.")
    elder_id = resolve_band_elder_id(db, hub.household_id, body.elder_profile_id) if body.elder_profile_id is not None else None
    band = LumoBand(hub_id=hub.id, slot_index=body.slot_index, ble_mac=mac, wear_mode=body.wear_mode, elder_profile_id=elder_id)
    try:
        db.add(band)
        db.flush()
        sync_msg = build_sync_config(db, hub)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise V2ApiError(409, "BAND_PAIR_CONFLICT", "Vòng đeo hoặc người thân đã được ghép nối khác.") from exc
    await ws_manager_v2.send_to_hub(hub.id, sync_msg)
    await _broadcast_telemetry(db, hub)
    return {"id": band.id, "slot_index": band.slot_index, "ble_mac": band.ble_mac, "wear_mode": band.wear_mode, "elder_profile_id": band.elder_profile_id}


@router.patch("/bands/{bid}")
async def patch_band(bid: int, body: BandPatch, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    band = db.get(LumoBand, bid)
    if band is None: raise V2ApiError(404, "BAND_NOT_FOUND", "Không tìm thấy vòng đeo.")
    hub = _owned_hub(db, band.hub_id, user.id, level="owner", lock=True)
    if "elder_profile_id" in body.model_fields_set:
        band.elder_profile_id = None if body.elder_profile_id is None else resolve_band_elder_id(db, hub.household_id, body.elder_profile_id, exclude_band_id=band.id)
    if body.wear_mode is not None:
        band.wear_mode = body.wear_mode
    try:
        sync_msg = build_sync_config(db, hub)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise V2ApiError(409, "BAND_PAIR_CONFLICT", "Người thân này đang gắn với vòng đeo khác.") from exc
    await ws_manager_v2.send_to_hub(hub.id, sync_msg)
    await _broadcast_telemetry(db, hub)
    return {"id": band.id, "slot_index": band.slot_index, "wear_mode": band.wear_mode, "elder_profile_id": band.elder_profile_id}


@router.delete("/bands/{bid}")
async def delete_band(bid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    band = db.get(LumoBand, bid)
    if band is None: raise V2ApiError(404, "BAND_NOT_FOUND", "Không tìm thấy vòng đeo.")
    hub = _owned_hub(db, band.hub_id, user.id, level="owner", lock=True)
    db.delete(band)
    db.flush()
    sync_msg = build_sync_config(db, hub)
    db.commit()
    await ws_manager_v2.send_to_hub(hub.id, sync_msg)
    await _broadcast_telemetry(db, hub)
    return {"status": "deleted"}


@router.post("/lumo/telemetry")
async def ingest_telemetry(hub_auth: tuple[LumoHub, bytes] = Depends(verify_hub_hmac), db: Session = Depends(get_db)):
    hub, raw_body = hub_auth
    try:
        payload = json.loads(raw_body) if raw_body else {}
    except (ValueError, TypeError) as exc:
        raise V2ApiError(422, "VALIDATION_ERROR", "Dữ liệu telemetry không hợp lệ.") from exc
    if not isinstance(payload, dict):
        raise V2ApiError(422, "VALIDATION_ERROR", "Dữ liệu telemetry phải là JSON object.")
    alerts: list[IncidentAlert] = []
    try:
        event = apply_hub_telemetry(db, hub, payload, datetime.now(timezone.utc), created_incidents=alerts)
    except ValueError as exc:
        raise V2ApiError(422, "VALIDATION_ERROR", "Dữ liệu telemetry không hợp lệ.") from exc
    db.commit()
    if event is not None:
        await ws_manager_v2.broadcast_household(hub.household_id, event)
    for alert in alerts:
        await notify_incident_channels(db, alert)
    return {"status": "ok"}


@router.post("/lumo/audio")
async def hub_ai_audio(hub_auth: tuple[LumoHub, bytes] = Depends(verify_hub_hmac), db: Session = Depends(get_db)):
    hub, raw_body = hub_auth
    if hub.household_id is None:
        raise V2ApiError(403, "HUB_UNCLAIMED", "Thiết bị chưa được gắn vào hộ gia đình.")
    household_id, hub_id, assignment = hub.household_id, hub.id, hub.claimed_at
    if not raw_body:
        raise V2ApiError(422, "EMPTY_AUDIO", "Thiếu dữ liệu âm thanh.")
    if len(raw_body) > MAX_HUB_AUDIO_BYTES:
        raise V2ApiError(413, "AUDIO_TOO_LARGE", "Đoạn ghi âm vượt quá giới hạn 1 MB.")
    if not hub_audio_limiter.allow(f"audio:{hub.id}", HUB_AUDIO_MAX_PER_MIN, 60.0):
        raise V2ApiError(429, "RATE_LIMITED", "Thiết bị đang gửi quá nhanh, vui lòng thử lại sau.")
    today = datetime.now(timezone.utc).date()
    claimed_quota = db.execute(
        update(LumoHub)
        .where(
            LumoHub.id == hub.id,
            or_(LumoHub.quota_reset_date != today, LumoHub.quota_reset_date.is_(None), LumoHub.daily_ai_quota_used < HUB_DAILY_AI_QUOTA),
        )
        .values(
            daily_ai_quota_used=case((LumoHub.quota_reset_date == today, LumoHub.daily_ai_quota_used + 1), else_=1),
            quota_reset_date=today,
        )
        .returning(LumoHub.daily_ai_quota_used)
    ).scalar_one_or_none()
    if claimed_quota is None:
        raise V2ApiError(429, "DAILY_AI_QUOTA_EXCEEDED", "Thiết bị đã đạt giới hạn hỏi đáp trong ngày.")
    db.commit()

    try:
        stt_text, answer, pcm_bytes = await asyncio.to_thread(run_v2_audio_pipeline, raw_body, household_id=household_id, hub_id=hub_id)
    except EmptySttError as exc:
        raise V2ApiError(422, "EMPTY_STT", "Chưa nghe rõ lời nói, vui lòng thử lại.") from exc
    except AiProviderError as exc:
        raise V2ApiError(502, "AI_UNAVAILABLE", "Trợ lý giọng nói tạm thời bận, vui lòng thử lại sau.") from exc
    except ValueError as exc:
        raise V2ApiError(422, "EMPTY_STT", "Chưa nghe rõ lời nói, vui lòng thử lại.") from exc
    db.refresh(hub, with_for_update=True)
    if hub.household_id != household_id or hub.claimed_at != assignment:
        raise V2ApiError(409, "HUB_ASSIGNMENT_CHANGED", "Thiết bị đã đổi hộ gia đình.")
    ai_memory.append_turn(household_id, hub_id, "user", stt_text)
    ai_memory.append_turn(hub.household_id, hub.id, "assistant", answer)
    now, checkin_event = datetime.now(timezone.utc), None
    if hub.household_id is not None:
        hub.last_checkin_at = now
        record_checkin(db, hub.household_id, now, "voice_reply")
        household = db.get(Household, hub.household_id)
        summary = serialize_checkin_summary(db, household, now) if household is not None else None
        if summary is not None:
            checkin_event = {"type": "checkin.recorded", "household_id": hub.household_id, "checkin": summary}
    db.commit()
    if checkin_event is not None:
        await ws_manager_v2.broadcast_household(household_id, checkin_event)
    wav_bytes = pcm_to_wav_bytes(pcm_bytes, sample_rate=SAMPLE_RATE_HZ)
    return Response(content=wav_bytes, media_type="audio/wav", headers={"Content-Length": str(len(wav_bytes)), "Cache-Control": "no-store"})


@router.get("/device/tts/{job_id}")
def device_get_tts_audio(job_id: str, hub_auth: tuple[LumoHub, bytes] = Depends(verify_hub_hmac)):
    hub, _ = hub_auth
    if hub.household_id is None:
        raise V2ApiError(403, "HUB_UNCLAIMED", "Thiết bị chưa được gắn vào hộ gia đình.")
    pcm_bytes = v2_tts_jobs.get(hub_tts_scope(hub.id, hub.claimed_at), job_id)
    if pcm_bytes is None:
        raise V2ApiError(404, "TTS_JOB_NOT_FOUND", "Không tìm thấy bản phát thoại.")
    wav_bytes = pcm_to_wav_bytes(pcm_bytes, sample_rate=SAMPLE_RATE_HZ)
    return Response(content=wav_bytes, media_type="audio/wav", headers={"Content-Length": str(len(wav_bytes)), "Cache-Control": "no-store"})
