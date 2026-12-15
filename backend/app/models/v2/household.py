from datetime import date, datetime

from sqlalchemy import BigInteger, Boolean, CHAR, CheckConstraint, Date, DateTime, ForeignKey, Index, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.models.user import User


class Base(DeclarativeBase):
    pass


class Household(Base):
    __tablename__ = "households"
    __table_args__ = (
        CheckConstraint("silence_threshold_hours BETWEEN 4 AND 24"),
        Index("idx_households_org", "organization_id", postgresql_where=text("organization_id IS NOT NULL")),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    organization_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("organizations.id", ondelete="SET NULL", name="fk_households_organization_id")
    )
    name: Mapped[str] = mapped_column(String(120))
    invite_code_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    invite_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    address: Mapped[str | None] = mapped_column(String(255))
    neighbor_name: Mapped[str | None] = mapped_column(String(150))
    neighbor_phone: Mapped[str | None] = mapped_column(String(20))
    timezone: Mapped[str] = mapped_column(String(50), server_default=text("'Asia/Ho_Chi_Minh'"))
    silence_threshold_hours: Mapped[int] = mapped_column(SmallInteger, server_default=text("12"))
    quiet_hours_enabled: Mapped[bool] = mapped_column(Boolean, server_default=text("TRUE"))
    quiet_start_time: Mapped[str] = mapped_column(CHAR(5), server_default=text("'21:30'"))
    quiet_end_time: Mapped[str] = mapped_column(CHAR(5), server_default=text("'06:00'"))
    ios_critical_alerts_enabled: Mapped[bool] = mapped_column(Boolean, server_default=text("FALSE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))


class HouseholdMember(Base):
    __tablename__ = "household_members"
    __table_args__ = (
        CheckConstraint("role IN ('owner', 'member')"),
        UniqueConstraint("household_id", "user_id"),
        Index("idx_hm_user", "user_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    household_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("households.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(BigInteger, ForeignKey(User.__table__.c.id, ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(String(20))
    relationship_label: Mapped[str | None] = mapped_column(String(60))
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))


class ElderProfile(Base):
    __tablename__ = "elder_profiles"
    __table_args__ = (
        CheckConstraint("gender IN ('male', 'female', 'other')"),
        CheckConstraint("mobility_group IN ('independent', 'rehab', 'assisted')"),
        Index("idx_elders_household", "household_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    household_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("households.id", ondelete="CASCADE"))
    display_name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str | None] = mapped_column(String(20))
    birth_year: Mapped[int | None] = mapped_column(SmallInteger)
    birth_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    last_birthday_notified_year: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(16))
    mobility_group: Mapped[str] = mapped_column(String(24), server_default=text("'independent'"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))
