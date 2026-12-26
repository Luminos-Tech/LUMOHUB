"""CRUD helpers and OTA validation policy for isolated /api/v2/admin/* endpoints."""
from __future__ import annotations

import re
from datetime import datetime, timedelta
from urllib.parse import urlparse

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.v2 import (
    Household,
    LumoBand,
    LumoHub,
    SafetyIncident,
    SecurityAuditLog,
    UserSessionV2,
)
from app.schemas.v2.admin_ops import (
    AdminAuditLogRead,
    AdminBandMeta,
    AdminHubRead,
    AdminOverviewRead,
    AdminUserRead,
)
from app.schemas.v2.device import OFFLINE_THRESHOLD_SECONDS

_SEMVER_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$")
_SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")
_BLOCKED_LEGACY_HOST = ".".join(("luminostech", "tech"))
_SENSITIVE_AUDIT_TOKENS = ("voice", "audio", "telemetry", "secret", "password", "token")


def is_hub_effectively_online(hub: LumoHub, now: datetime) -> bool:
    if not hub.is_online:
        return False
    if hub.last_heartbeat_at is not None:
        return (now - hub.last_heartbeat_at).total_seconds() <= OFFLINE_THRESHOLD_SECONDS
    return True


def _sanitize_audit_metadata(raw: dict | None) -> dict:
    if not isinstance(raw, dict):
        return {}
    clean: dict = {}
    for k, v in raw.items():
        kl = str(k).lower()
        if any(tok in kl for tok in _SENSITIVE_AUDIT_TOKENS):
            continue
        clean[str(k)] = v if isinstance(v, (str, int, float, bool, type(None))) else str(v)[:120]
    return clean


def build_admin_overview(db: Session, now: datetime, *, audit_limit: int = 20) -> AdminOverviewRead:
    users_total = int(db.scalar(select(func.count(User.id))) or 0)
    active_users = int(db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0)
    households_total = int(db.scalar(select(func.count(Household.id))) or 0)
    online_cutoff = now - timedelta(seconds=OFFLINE_THRESHOLD_SECONDS)
    hubs_total = int(db.scalar(select(func.count(LumoHub.id))) or 0)
    hubs_online = int(
        db.scalar(
            select(func.count(LumoHub.id)).where(
                LumoHub.is_online.is_(True),
                or_(LumoHub.last_heartbeat_at.is_(None), LumoHub.last_heartbeat_at >= online_cutoff),
            )
        )
        or 0
    )
    bands_total = int(db.scalar(select(func.count(LumoBand.id))) or 0)
    open_incidents = int(db.scalar(select(func.count(SafetyIncident.id)).where(SafetyIncident.status == "open")) or 0)
    checking_incidents = int(db.scalar(select(func.count(SafetyIncident.id)).where(SafetyIncident.status == "checking")) or 0)
    logs = list(
        db.scalars(
            select(SecurityAuditLog)
            .where(SecurityAuditLog.event_code != "hmac_nonce")
            .order_by(SecurityAuditLog.id.desc())
            .limit(audit_limit)
        )
    )
    return AdminOverviewRead(
        users_total=users_total,
        active_users=active_users,
        households_total=households_total,
        hubs_total=hubs_total,
        hubs_online=hubs_online,
        hubs_offline=hubs_total - hubs_online,
        bands_total=bands_total,
        open_incidents=open_incidents,
        checking_incidents=checking_incidents,
        recent_audit_logs=[
            AdminAuditLogRead(
                id=row.id,
                event_code=row.event_code,
                actor_user_id=row.actor_user_id,
                household_id=row.household_id,
                hub_id=row.hub_id,
                ip_masked=row.ip_masked,
                metadata=_sanitize_audit_metadata(row.metadata_json),
                created_at=row.created_at,
            )
            for row in logs
        ],
    )


def _active_session_counts(db: Session, user_ids: list[int], now: datetime) -> dict[int, int]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(UserSessionV2.user_id, func.count(func.distinct(UserSessionV2.family_id)))
        .where(
            UserSessionV2.user_id.in_(user_ids),
            UserSessionV2.revoked_at.is_(None),
            UserSessionV2.expires_at > now,
        )
        .group_by(UserSessionV2.user_id)
    ).all()
    return {int(uid): int(cnt) for uid, cnt in rows}


def list_admin_users(
    db: Session,
    now: datetime,
    *,
    limit: int = 50,
    offset: int = 0,
    q: str | None = None,
) -> list[AdminUserRead]:
    stmt = select(User).order_by(User.id.asc()).limit(limit).offset(offset)
    if q and q.strip():
        like_pat = f"%{q.strip()}%"
        stmt = stmt.where(User.email.ilike(like_pat) | User.full_name.ilike(like_pat))
    users = list(db.scalars(stmt))
    counts = _active_session_counts(db, [u.id for u in users], now)
    return [
        AdminUserRead(
            id=u.id,
            email=u.email,
            full_name=u.full_name,
            role=u.role,
            is_active=bool(u.is_active),
            active_sessions=counts.get(u.id, 0),
            created_at=u.created_at,
        )
        for u in users
    ]


def to_admin_user_read(db: Session, user: User, now: datetime) -> AdminUserRead:
    counts = _active_session_counts(db, [user.id], now)
    return AdminUserRead(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=bool(user.is_active),
        active_sessions=counts.get(user.id, 0),
        created_at=user.created_at,
    )


def revoke_all_user_sessions(db: Session, *, user_id: int, now: datetime) -> int:
    from app.services.v2.refresh_grace import invalidate_family_grace

    res = db.execute(
        update(UserSessionV2)
        .where(UserSessionV2.user_id == user_id, UserSessionV2.revoked_at.is_(None))
        .values(revoked_at=now)
        .returning(UserSessionV2.family_id)
    )
    fids = list(dict.fromkeys(res.scalars().all()))
    for fid in fids:
        invalidate_family_grace(user_id, fid)
    return len(fids)


def list_admin_hubs(db: Session, now: datetime, *, limit: int = 50, offset: int = 0) -> list[AdminHubRead]:
    hubs = list(db.scalars(select(LumoHub).order_by(LumoHub.id.asc()).limit(limit).offset(offset)))
    hub_ids = [h.id for h in hubs]
    bands_by_hub: dict[int, list[AdminBandMeta]] = {}
    if hub_ids:
        for b in db.scalars(select(LumoBand).where(LumoBand.hub_id.in_(hub_ids)).order_by(LumoBand.slot_index)):
            bands_by_hub.setdefault(b.hub_id, []).append(
                AdminBandMeta(
                    id=b.id,
                    slot_index=b.slot_index,
                    ble_mac=b.ble_mac,
                    is_ble_connected=bool(b.is_ble_connected),
                    battery_pct=b.battery_pct,
                )
            )
    return [
        AdminHubRead(
            id=h.id,
            serial_code=h.serial_code,
            household_id=h.household_id,
            firmware_version=h.firmware_version,
            connection_type=h.connection_type,
            rssi_dbm=h.rssi_dbm,
            is_online=is_hub_effectively_online(h, now),
            last_heartbeat_at=h.last_heartbeat_at,
            bands=bands_by_hub.get(h.id, []),
        )
        for h in hubs
    ]


def parse_semver(ver: str) -> tuple[int, int, int, int, tuple[tuple[int, int | str], ...]]:
    m = _SEMVER_RE.fullmatch((ver or "").strip())
    if not m:
        raise ValueError("OTA_VERSION_INVALID")
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if any(p > 65535 for p in (major, minor, patch)):
        raise ValueError("OTA_VERSION_INVALID")
    raw_pre = m.group(4)
    if not raw_pre:
        return (major, minor, patch, 1, ())
    pre_parts = tuple(
        (0, int(seg)) if seg.isdigit() else (1, seg)
        for seg in raw_pre.split(".")
    )
    return (major, minor, patch, 0, pre_parts)


def validate_ota_dispatch(
    url: str,
    version: str,
    sha256: str,
    *,
    current_version: str | None = None,
) -> tuple[str, str, str]:
    from app.core.config import settings

    clean_url = (url or "").strip()
    parsed = urlparse(clean_url)
    host = (parsed.hostname or "").lower()
    if (
        parsed.scheme != "https"
        or not host
        or parsed.username is not None
        or parsed.password is not None
        or bool(parsed.fragment)
        or parsed.port not in (None, 443)
        or _BLOCKED_LEGACY_HOST in host
        or host not in settings.ota_allowed_hosts_set
    ):
        raise ValueError("OTA_URL_INVALID")

    clean_ver = (version or "").strip()
    target_parts = parse_semver(clean_ver)
    if current_version and current_version.strip():
        try:
            current_parts = parse_semver(current_version)
        except ValueError as exc:
            raise ValueError("OTA_DOWNGRADE_REJECTED") from exc
        if target_parts <= current_parts:
            raise ValueError("OTA_DOWNGRADE_REJECTED")

    clean_sha = (sha256 or "").strip().lower()
    if not _SHA256_RE.fullmatch(clean_sha):
        raise ValueError("OTA_SHA256_INVALID")
    return clean_url, clean_ver, clean_sha
