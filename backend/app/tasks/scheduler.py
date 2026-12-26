import asyncio
import logging
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger
from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.reminder import Reminder
from app.models.event import Event
from app.crud.device import get_devices_by_user
from app.crud.reminder import mark_reminder_sent
from app.crud.notification import create_notification
from app.services.tts_service import SAMPLE_RATE_HZ, tts_queue
from app.websocket.manager import manager
from app.websocket.notification_manager import notification_manager
from app.utils.timezone import VIETNAM_TIMEZONE, as_local, as_utc
from datetime import datetime, timezone
import os
from sqlalchemy import select
from app.core.config import settings

logger = logging.getLogger(__name__)


_LEADER_LOCK_CACHE: dict[tuple[str, str, int, int], object] = {}


def _get_leader_lock():
    url = (settings.REDIS_URL or "").strip()
    if not url:
        return None
    from app.services.v2.redis_state import RedisLeaderLock, get_sync_redis

    client = get_sync_redis(url)
    if client is None:
        return None
    ttl = max(15, int(settings.SCHEDULER_LOCK_TTL_SECONDS))
    key = f"{(settings.REDIS_KEY_PREFIX or 'lumo:v2').strip().rstrip(':')}:scheduler:leader"
    cache_key = (url, key, ttl, os.getpid())
    lock = _LEADER_LOCK_CACHE.get(cache_key)
    if lock is None:
        lock = RedisLeaderLock(client, key=key, ttl_seconds=ttl)
        _LEADER_LOCK_CACHE[cache_key] = lock
    return lock


def acquire_scheduler_leadership() -> bool:
    lock = _get_leader_lock()
    if lock is None:
        return True
    return bool(lock.acquire())


def release_scheduler_leadership() -> None:
    lock = _get_leader_lock()
    if lock is not None:
        lock.release()


async def renew_scheduler_leadership() -> None:
    await asyncio.to_thread(acquire_scheduler_leadership)


scheduler = AsyncIOScheduler(timezone=VIETNAM_TIMEZONE)


async def _dispatch_lumo_tts(device_code: str, job: dict) -> None:
    """Gửi lệnh phát TTS qua WebSocket cho Hub đang online và chốt ACK."""
    extra = {
        "job_id": job["id"],
        "lease": job["lease"],
        "volume": job["volume"],
        "audio_bytes": job["audio_bytes"],
        "sample_rate": SAMPLE_RATE_HZ,
        "audio_path": f"/api/v1/devices/code/{device_code}/audio/{job['id']}?lease={job['lease']}",
    }
    try:
        result = await manager.execute_command(device_code, "speak", extra=extra, timeout=65.0)
        ack_status = "played" if result.get("status") == "completed" else "failed"
    except Exception:
        ack_status = "failed"
    try:
        tts_queue.ack(device_code, job["id"], job["lease"], ack_status)
    except Exception:
        pass


async def _enqueue_lumo_reminder_tts(db: Session, user_id: int, event_title: str) -> None:
    devices = get_devices_by_user(db, user_id)
    speech_text = f"Nhắc lịch: {event_title}"
    for dev in devices:
        device_code = getattr(dev, "device_id", None)
        if not isinstance(device_code, str) or not getattr(dev, "is_active", False):
            continue
        status = manager.control_status(device_code)
        online_tts = bool(status.get("connected") and status.get("tts_stream"))
        try:
            job = await asyncio.to_thread(
                tts_queue.enqueue,
                device_code,
                speech_text,
                priority=5,
                claim_immediately=online_tts,
            )
            if online_tts:
                asyncio.create_task(_dispatch_lumo_tts(device_code, job))
        except Exception as tts_err:
            logger.warning("Lumo reminder TTS failed for %s: %s", device_code, type(tts_err).__name__)


async def check_reminders():
    if not acquire_scheduler_leadership():
        return
    db: Session = SessionLocal()
    try:
        now = datetime.now(timezone.utc)

        # Fetch all unsent reminders with their events
        from datetime import timedelta
        rows = db.execute(
            select(Reminder).join(Reminder.event)
            .where(Reminder.is_sent == False)
        ).scalars().all()

        triggered = []
        for reminder in rows:
            event = reminder.event
            remind_at = as_utc(event.start_time) - timedelta(minutes=reminder.remind_before_minutes)
            if now >= remind_at:
                triggered.append(reminder)

        for reminder in triggered:
            event = reminder.event
            user_id = event.user_id

            # Create notification
            title = f"⏰ Nhắc lịch: {event.title}"
            content = (
                f"Sự kiện '{event.title}' sẽ bắt đầu lúc "
                f"{as_local(event.start_time).strftime('%H:%M %d/%m/%Y')}."
            )
            notification = create_notification(
                db,
                user_id=user_id,
                title=title,
                content=content,
                event_id=event.id,
                channel=reminder.channel,
            )
            await notification_manager.publish_notification(notification)

            # Send via WebSocket if channel = lumo
            if reminder.channel == "lumo":
                reminder_payload = {
                    "type": "reminder",
                    "event_id": event.id,
                    "title": event.title,
                    "message": content,
                    "start_time": as_local(event.start_time).isoformat(),
                }
                for dev in get_devices_by_user(db, user_id):
                    code = getattr(dev, "device_id", None)
                    if getattr(dev, "is_active", False) and isinstance(code, str) and code in manager.active_connections:
                        await manager.send_reminder(code, reminder_payload)
                await _enqueue_lumo_reminder_tts(db, user_id, event.title)

            mark_reminder_sent(db, reminder)
            logger.info("Reminder sent for event [%s] %s -> user %s", event.id, event.title, user_id)

    except Exception as e:
        logger.warning("Reminder scheduler error: %s", type(e).__name__)
    finally:
        db.close()


async def cleanup_expired_sessions():
    if not acquire_scheduler_leadership():
        return
    db: Session = SessionLocal()
    try:
        from app.models.user_session import UserSession
        now = datetime.now(timezone.utc)
        expired = db.execute(
            select(UserSession).where(UserSession.expires_at <= now)
        ).scalars().all()
        for s in expired:
            db.delete(s)
        if expired:
            db.commit()
            logger.info("Cleaned %s expired sessions.", len(expired))
    except Exception as e:
        logger.warning("Session cleanup error: %s", type(e).__name__)
    finally:
        db.close()


async def cleanup_device_logs():
    manager.logs.expire()


async def _run_v2_job(job):
    if await asyncio.to_thread(acquire_scheduler_leadership):
        await job()


def start_scheduler():
    from app.tasks import scheduler_v2

    acquire_scheduler_leadership()
    renew_every = max(10, int(settings.SCHEDULER_LOCK_TTL_SECONDS) // 3)
    scheduler.add_job(renew_scheduler_leadership, IntervalTrigger(seconds=renew_every, timezone=VIETNAM_TIMEZONE), id="renew_scheduler_leader", replace_existing=True)
    if settings.ENABLE_LEGACY_V1 and not settings.v2_strict and not settings.is_production:
        scheduler.add_job(check_reminders, IntervalTrigger(minutes=1, timezone=VIETNAM_TIMEZONE), id="check_reminders", replace_existing=True)
        scheduler.add_job(cleanup_expired_sessions, IntervalTrigger(hours=1, timezone=VIETNAM_TIMEZONE), id="cleanup_sessions", replace_existing=True)
        scheduler.add_job(cleanup_device_logs, IntervalTrigger(seconds=30, timezone=VIETNAM_TIMEZONE), id="cleanup_device_logs", replace_existing=True)
    for job, interval in (
        (scheduler_v2.dispatch_care_schedules, 30),
        (scheduler_v2.detect_device_alerts, 60),
        (scheduler_v2.detect_abnormal_silence, 300),
        (scheduler_v2.dispatch_elder_birthday_notifications, 900),
        (scheduler_v2.cleanup_expired_v2_sessions, 3600),
    ):
        scheduler.add_job(
            _run_v2_job, IntervalTrigger(seconds=interval, timezone=VIETNAM_TIMEZONE),
            args=(job,), id=job.__name__, replace_existing=True,
        )
    scheduler.start()
    logger.info("Scheduler started.")


def stop_scheduler():
    try:
        scheduler.shutdown()
    finally:
        release_scheduler_leadership()
