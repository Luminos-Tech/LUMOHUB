"""Web Push VAPID subscription model."""
from uuid import UUID as UUIDValue

from sqlalchemy import BigInteger, Boolean, ForeignKey, Index, String, TIMESTAMP, Uuid
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from app.db.session import Base


class PushSubscription(Base):
    """Web Push subscription record bound to an optional login session family."""

    __tablename__ = "push_subscriptions"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    endpoint: Mapped[str] = mapped_column(String(512), nullable=False, unique=True)
    p256dh: Mapped[str] = mapped_column(String(256), nullable=False)
    auth: Mapped[str] = mapped_column(String(128), nullable=False)
    session_family_id: Mapped[UUIDValue | None] = mapped_column(Uuid, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[object] = mapped_column(TIMESTAMP, nullable=False, server_default=func.now())
    last_used_at: Mapped[object] = mapped_column(TIMESTAMP, nullable=True)

    __table_args__ = (
        Index("ix_push_subs_user_active", "user_id", "is_active"),
        Index("ix_push_subs_user_family", "user_id", "session_family_id"),
    )
