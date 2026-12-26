from datetime import datetime
from uuid import UUID as UUIDValue

from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Index, SmallInteger, String, Text, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.user import User
from .household import Base


class SafetyIncident(Base):
    __tablename__ = "safety_incidents"
    __table_args__ = (
        CheckConstraint("incident_type IN ('critical_fall', 'soft_fall', 'abnormal_silence', 'sos_button', 'hub_offline', 'hub_power_lost', 'band_battery_low')"),
        CheckConstraint("severity IN ('info', 'warning', 'critical')"),
        CheckConstraint("status IN ('open', 'checking', 'resolved', 'false_alarm')"),
        UniqueConstraint("household_id", "client_event_uuid", name="uq_safety_incidents_household_uuid"),
        Index("idx_incidents_hh_status", "household_id", "status", text("created_at DESC")),
        Index("uq_active_system_incident", "household_id", "incident_type", unique=True, postgresql_where=text("status IN ('open', 'checking') AND incident_type IN ('abnormal_silence', 'hub_offline', 'hub_power_lost')")),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    household_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("households.id", ondelete="CASCADE"))
    hub_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("lumo_hubs.id", ondelete="SET NULL"))
    band_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("lumo_bands.id", ondelete="SET NULL"))
    elder_profile_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("elder_profiles.id", ondelete="SET NULL"))
    client_event_uuid: Mapped[str | None] = mapped_column(String(64))
    incident_type: Mapped[str] = mapped_column(String(32))
    severity: Mapped[str] = mapped_column(String(16))
    ai_class: Mapped[int | None] = mapped_column(SmallInteger)
    ai_confidence_pct: Mapped[int | None] = mapped_column(SmallInteger)
    status: Mapped[str] = mapped_column(String(20), server_default=text("'open'"))
    checking_by_user_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey(User.__table__.c.id, ondelete="SET NULL"))
    checking_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by_user_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey(User.__table__.c.id, ondelete="SET NULL"))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolution_note: Mapped[str | None] = mapped_column(Text)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))


class UserSessionV2(Base):
    __tablename__ = "user_sessions_v2"
    __table_args__ = (
        CheckConstraint("platform IN ('web', 'ios', 'android')"),
        Index("idx_sessions_v2_family", "family_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey(User.__table__.c.id, ondelete="CASCADE"))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    family_id: Mapped[UUIDValue] = mapped_column(UUID)
    platform: Mapped[str] = mapped_column(String(16))
    device_name: Mapped[str | None] = mapped_column(String(100))
    ip_prefix: Mapped[str | None] = mapped_column(String(45))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))


class MobilePushToken(Base):
    __tablename__ = "mobile_push_tokens"
    __table_args__ = (
        CheckConstraint("platform IN ('ios', 'android')"),
        CheckConstraint("token_provider IN ('expo', 'fcm', 'apns')"),
        Index("idx_mobile_push_user_family", "user_id", "session_family_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey(User.__table__.c.id, ondelete="CASCADE"))
    platform: Mapped[str] = mapped_column(String(16))
    push_token: Mapped[str] = mapped_column(Text, unique=True)
    token_provider: Mapped[str] = mapped_column(String(16))
    device_name: Mapped[str | None] = mapped_column(String(100))
    session_family_id: Mapped[UUIDValue | None] = mapped_column(UUID, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=text("TRUE"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))


class SecurityAuditLog(Base):
    __tablename__ = "security_audit_logs"
    __table_args__ = (
        Index("idx_audit_hh_time", "household_id", text("created_at DESC")),
        Index(
            "idx_audit_hmac_nonce_digest",
            text("(metadata_json->>'digest')"),
            postgresql_where=text("event_code = 'hmac_nonce'"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    household_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("households.id", ondelete="SET NULL"))
    actor_user_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey(User.__table__.c.id, ondelete="SET NULL"))
    hub_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("lumo_hubs.id", ondelete="SET NULL"))
    event_code: Mapped[str] = mapped_column(String(64))
    ip_masked: Mapped[str | None] = mapped_column(String(45))
    metadata_json: Mapped[dict] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))
