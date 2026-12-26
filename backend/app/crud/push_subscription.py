"""CRUD helpers for Web Push VAPID subscriptions."""
from datetime import datetime, timezone
from typing import List
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.push_subscription import PushSubscription


def upsert_subscription(
    db: Session,
    user_id: int,
    endpoint: str,
    p256dh: str,
    auth: str,
    *,
    session_family_id: UUID | None = None,
) -> PushSubscription:
    """Create or update a Web Push subscription owned by user_id."""
    existing = db.execute(
        select(PushSubscription).where(PushSubscription.endpoint == endpoint)
    ).scalars().first()

    now = datetime.now(timezone.utc)
    if existing:
        if existing.is_active and existing.user_id != user_id:
            raise PermissionError("PUSH_SUBSCRIPTION_CONFLICT")
        existing.user_id = user_id
        existing.p256dh = p256dh
        existing.auth = auth
        existing.session_family_id = session_family_id
        existing.is_active = True
        existing.last_used_at = now
        db.commit()
        db.refresh(existing)
        return existing

    sub = PushSubscription(
        user_id=user_id,
        endpoint=endpoint,
        p256dh=p256dh,
        auth=auth,
        session_family_id=session_family_id,
        is_active=True,
        last_used_at=now,
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return sub


def prune_user_subscriptions(
    db: Session,
    *,
    user_id: int,
    exclude_endpoint: str | None = None,
    keep_limit: int = 9,
) -> int:
    stmt = (
        select(PushSubscription.id)
        .where(PushSubscription.user_id == user_id, PushSubscription.is_active.is_(True))
        .order_by(PushSubscription.last_used_at.desc().nullslast(), PushSubscription.id.desc())
    )
    if exclude_endpoint is not None:
        stmt = stmt.where(PushSubscription.endpoint != exclude_endpoint)
    active_ids = list(db.scalars(stmt))
    excess_ids = active_ids[keep_limit:]
    if not excess_ids:
        return 0
    res = db.execute(delete(PushSubscription).where(PushSubscription.id.in_(excess_ids)))
    db.flush()
    return int(res.rowcount or 0)


def deactivate_subscription(db: Session, endpoint: str, *, user_id: int | None = None) -> bool:
    """Deactivate a subscription by endpoint."""
    stmt = select(PushSubscription).where(PushSubscription.endpoint == endpoint)
    if user_id is not None:
        stmt = stmt.where(PushSubscription.user_id == user_id)
    sub = db.execute(stmt).scalars().first()
    if not sub:
        return False
    sub.is_active = False
    db.commit()
    return True


def get_user_subscriptions(db: Session, user_id: int) -> List[PushSubscription]:
    """Return all active Web Push subscriptions for a user."""
    return list(db.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == user_id,
            PushSubscription.is_active == True,
        )
    ).scalars().all())


def delete_user_subscriptions(db: Session, user_id: int) -> int:
    """Delete every Web Push subscription owned by user_id."""
    subs = db.execute(
        select(PushSubscription).where(PushSubscription.user_id == user_id)
    ).scalars().all()
    count = len(subs)
    for s in subs:
        db.delete(s)
    db.commit()
    return count


def get_all_active_subscriptions(db: Session) -> List[PushSubscription]:
    """Return all active Web Push subscriptions."""
    return list(db.execute(
        select(PushSubscription).where(PushSubscription.is_active == True)
    ).scalars().all())
