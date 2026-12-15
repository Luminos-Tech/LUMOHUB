from datetime import date, datetime

from sqlalchemy import BigInteger, Boolean, CHAR, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, SmallInteger, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.user import User
from .household import Base


class VoiceMessage(Base):
    __tablename__ = "voice_messages"
    __table_args__ = (
        CheckConstraint("slot_key IN ('greeting', 'health', 'checkin', 'medicine') OR slot_key LIKE 'custom_%'"),
        CheckConstraint("audio_codec IN ('pcm_24k', 'pcm_16k')"),
        CheckConstraint("duration_ms BETWEEN 500 AND 30000"),
        UniqueConstraint("household_id", "slot_key"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    household_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("households.id", ondelete="CASCADE"))
    uploaded_by_user_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey(User.__table__.c.id, ondelete="SET NULL"))
    slot_key: Mapped[str] = mapped_column(String(24))
    title: Mapped[str] = mapped_column(String(100))
    storage_path: Mapped[str] = mapped_column(Text)
    encryption_iv: Mapped[str] = mapped_column(String(32))
    audio_codec: Mapped[str] = mapped_column(String(16), server_default=text("'pcm_24k'"))
    duration_ms: Mapped[int] = mapped_column(Integer)
    sha256_hash: Mapped[str] = mapped_column(String(64))
    synced_to_hub_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))


class CareSchedule(Base):
    __tablename__ = "care_schedules"
    __table_args__ = (
        CheckConstraint("schedule_type IN ('morning_greeting', 'medicine', 'checkin_prompt', 'evening_care', 'birthday', 'custom')"),
        CheckConstraint("days_mask BETWEEN 1 AND 127"),
        Index("idx_schedules_active", "is_enabled", "time_of_day"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    household_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("households.id", ondelete="CASCADE"))
    schedule_type: Mapped[str] = mapped_column(String(24))
    title: Mapped[str] = mapped_column(String(150))
    time_of_day: Mapped[str] = mapped_column(CHAR(5))
    days_mask: Mapped[int] = mapped_column(SmallInteger, server_default=text("127"))
    scheduled_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    completed_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    voice_message_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("voice_messages.id", ondelete="SET NULL"))
    tts_text: Mapped[str | None] = mapped_column(String(300))
    is_enabled: Mapped[bool] = mapped_column(Boolean, server_default=text("TRUE"))
    last_triggered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class DailyCheckin(Base):
    __tablename__ = "daily_checkins"
    __table_args__ = (
        CheckConstraint("checkin_source IN ('hub_button', 'voice_reply')"),
        UniqueConstraint("household_id", "checkin_date"),
        Index("idx_checkins_hh_date", "household_id", text("checkin_date DESC")),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    household_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("households.id", ondelete="CASCADE"))
    checkin_date: Mapped[date] = mapped_column(Date)
    first_checkin_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_checkin_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    checkin_source: Mapped[str] = mapped_column(String(24))
    total_interactions: Mapped[int] = mapped_column(Integer, server_default=text("1"))
