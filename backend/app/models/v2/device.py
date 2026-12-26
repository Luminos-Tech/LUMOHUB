from datetime import date, datetime

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, SmallInteger, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from .household import Base


class LumoHub(Base):
    __tablename__ = "lumo_hubs"
    __table_args__ = (
        CheckConstraint("connection_type IN ('wifi', 'lte_4g')"),
        CheckConstraint("battery_pct BETWEEN 0 AND 100"),
        CheckConstraint("speaker_volume BETWEEN 0 AND 100"),
        CheckConstraint("led_brightness BETWEEN 0 AND 100"),
        CheckConstraint("grace_period_sec BETWEEN 10 AND 30"),
        Index("idx_hubs_household", "household_id"),
        Index("idx_hubs_online_hb", "is_online", "last_heartbeat_at"),
        Index("uq_lumo_hubs_one_per_household", "household_id", unique=True, postgresql_where=text("household_id IS NOT NULL")),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    household_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("households.id", ondelete="SET NULL"))
    serial_code: Mapped[str] = mapped_column(String(32), unique=True)
    legacy_device_code: Mapped[str | None] = mapped_column(String(4), unique=True)
    device_secret_enc: Mapped[str] = mapped_column(Text)
    claim_pin_hash: Mapped[str] = mapped_column(String(128))
    connection_type: Mapped[str] = mapped_column(String(16), server_default=text("'wifi'"))
    firmware_version: Mapped[str | None] = mapped_column(String(64))
    battery_pct: Mapped[int | None] = mapped_column(SmallInteger)
    is_charging_ac: Mapped[bool] = mapped_column(Boolean, server_default=text("TRUE"))
    power_lost_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    speaker_volume: Mapped[int] = mapped_column(SmallInteger, server_default=text("80"))
    led_brightness: Mapped[int] = mapped_column(SmallInteger, server_default=text("70"))
    grace_period_sec: Mapped[int] = mapped_column(SmallInteger, server_default=text("20"))
    mic_muted_hw: Mapped[bool] = mapped_column(Boolean, server_default=text("FALSE"))
    capabilities: Mapped[list] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    is_online: Mapped[bool] = mapped_column(Boolean, server_default=text("FALSE"))
    rssi_dbm: Mapped[int | None] = mapped_column(SmallInteger)
    daily_ai_quota_used: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    quota_reset_date: Mapped[date] = mapped_column(Date, server_default=text("CURRENT_DATE"))
    last_heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_checkin_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))


class LumoBand(Base):
    __tablename__ = "lumo_bands"
    __table_args__ = (
        CheckConstraint("slot_index IN (1, 2)"),
        CheckConstraint("wear_mode IN ('wrist_band', 'chest_pendant')"),
        CheckConstraint("battery_pct BETWEEN 0 AND 100"),
        UniqueConstraint("hub_id", "slot_index"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    hub_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("lumo_hubs.id", ondelete="CASCADE"))
    elder_profile_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("elder_profiles.id", ondelete="SET NULL"), unique=True)
    slot_index: Mapped[int] = mapped_column(SmallInteger)
    ble_mac: Mapped[str] = mapped_column(String(17), unique=True)
    wear_mode: Mapped[str] = mapped_column(String(24), server_default=text("'wrist_band'"))
    battery_pct: Mapped[int | None] = mapped_column(SmallInteger)
    battery_low_alerted: Mapped[bool] = mapped_column(Boolean, server_default=text("FALSE"))
    is_ble_connected: Mapped[bool] = mapped_column(Boolean, server_default=text("FALSE"))
    last_raw_steps: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    steps_today: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    activity_minutes_today: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    last_raw_activity_minutes: Mapped[int | None] = mapped_column(Integer)
    activity_date: Mapped[date | None] = mapped_column(Date)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
