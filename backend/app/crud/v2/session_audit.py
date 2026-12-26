from dataclasses import dataclass
from uuid import uuid4

from sqlalchemy import select, update

from app.core.security_v2 import sha256_hex
from app.models.v2 import SecurityAuditLog, UserSessionV2
from app.services.v2.refresh_grace import invalidate_family_grace, lookup_refresh_grace


@dataclass(frozen=True)
class Rotation:
    status: str
    session: UserSessionV2 | None = None
    user_id: int | None = None
    family_id: object | None = None
    replacement_token: str | None = None


def append_audit(db, event_code, *, actor_user_id=None, household_id=None, hub_id=None,
                 ip_masked=None, metadata=None):
    log = SecurityAuditLog(event_code=event_code, actor_user_id=actor_user_id,
                           household_id=household_id, hub_id=hub_id, ip_masked=ip_masked,
                           metadata_json=metadata or {})
    db.add(log)
    db.flush()
    return log

def create_session(db, *, user_id, token, platform, expires_at, device_name=None, ip_prefix=None):
    row = UserSessionV2(user_id=user_id, token_hash=sha256_hex(token), family_id=uuid4(),
                        platform=platform, expires_at=expires_at, device_name=device_name,
                        ip_prefix=ip_prefix)
    db.add(row)
    db.flush()
    return row

def revoke_family(db, *, family_id, user_id, now):
    # The original row is retained as the stable, per-family lock.
    db.scalar(select(UserSessionV2.id).where(
        UserSessionV2.family_id == family_id, UserSessionV2.user_id == user_id,
    ).order_by(UserSessionV2.id).limit(1).with_for_update())
    db.execute(update(UserSessionV2).where(
        UserSessionV2.family_id == family_id, UserSessionV2.user_id == user_id,
        UserSessionV2.revoked_at.is_(None),
    ).values(revoked_at=now))
    invalidate_family_grace(user_id, family_id)


def rotate_session(db, *, token, replacement, now, expires_at, ip_prefix=None):
    """Commit even when status is 'reuse' so revocation and audit survive."""
    row = db.scalar(select(UserSessionV2).where(UserSessionV2.token_hash == sha256_hex(token)))
    if row is None:
        return Rotation("invalid")
    db.scalar(select(UserSessionV2.id).where(
        UserSessionV2.family_id == row.family_id,
    ).order_by(UserSessionV2.id).limit(1).with_for_update())
    db.refresh(row)
    if row.revoked_at is not None:
        grace = lookup_refresh_grace(old_token=token, ip_prefix=ip_prefix)
        if (
            grace is not None
            and str(grace.get("family_id")) == str(row.family_id)
            and is_session_family_active(db, user_id=row.user_id, family_id=row.family_id, now=now)
        ):
            return Rotation(
                "grace",
                session=row,
                user_id=row.user_id,
                family_id=row.family_id,
                replacement_token=str(grace["refresh_token"]),
            )
        revoke_family(db, family_id=row.family_id, user_id=row.user_id, now=now)
        append_audit(db, "REFRESH_TOKEN_REUSE", actor_user_id=row.user_id)
        return Rotation("reuse", user_id=row.user_id, family_id=row.family_id)
    if row.expires_at <= now:
        return Rotation("invalid")
    row.revoked_at = now
    successor = UserSessionV2(
        user_id=row.user_id, family_id=row.family_id, token_hash=sha256_hex(replacement),
        platform=row.platform, device_name=row.device_name, ip_prefix=row.ip_prefix,
        expires_at=expires_at,
    )
    db.add(successor)
    db.flush()
    return Rotation("rotated", successor)


def is_session_family_active(db, *, user_id: int, family_id, now) -> bool:
    row_id = db.scalar(
        select(UserSessionV2.id)
        .where(
            UserSessionV2.user_id == user_id,
            UserSessionV2.family_id == family_id,
            UserSessionV2.revoked_at.is_(None),
            UserSessionV2.expires_at > now,
        )
        .limit(1)
    )
    return row_id is not None
