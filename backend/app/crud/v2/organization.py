"""Atomic B2B organization, staff RBAC, and room CRUD operations."""
from __future__ import annotations

from datetime import datetime, timedelta
import secrets

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security_v2 import sha256_hex
from app.crud.v2.household import require_member
from app.models.user import User
from app.models.v2 import Household, HouseholdMember, LumoHub, Organization, OrganizationInvite, OrganizationMember


def require_org_member(
    db: Session,
    org_id: int,
    user_id: int,
    *,
    allowed_roles: tuple[str, ...] | None = None,
    lock: bool = False,
) -> tuple[Organization, OrganizationMember]:
    org = db.scalar(select(Organization).where(Organization.id == org_id, Organization.is_active.is_(True)))
    member_stmt = select(OrganizationMember).where(
        OrganizationMember.organization_id == org_id,
        OrganizationMember.user_id == user_id,
    )
    if lock:
        member_stmt = member_stmt.with_for_update(read=True)
    member = db.scalar(member_stmt)
    if org is None or member is None:
        raise PermissionError("ORG_FORBIDDEN")
    if allowed_roles is not None and member.role not in allowed_roles:
        raise PermissionError("ORG_FORBIDDEN")
    return org, member


def create_organization(
    db: Session,
    owner_user_id: int,
    *,
    name: str,
    slug: str,
    org_type: str,
    contact_phone: str | None,
    address: str | None,
    timezone: str,
    ios_critical_alerts_enabled: bool,
) -> Organization:
    if db.scalar(select(Organization.id).where(Organization.slug == slug)) is not None:
        raise ValueError("ORG_SLUG_EXISTS")
    org = Organization(
        name=name,
        slug=slug,
        org_type=org_type,
        contact_phone=contact_phone,
        address=address,
        timezone=timezone,
        ios_critical_alerts_enabled=ios_critical_alerts_enabled,
        is_active=True,
    )
    db.add(org)
    db.flush()
    db.add(OrganizationMember(organization_id=org.id, user_id=owner_user_id, role="org_admin"))
    db.flush()
    return org


def list_user_organizations(db: Session, user_id: int) -> list[tuple[Organization, str]]:
    rows = db.execute(
        select(Organization, OrganizationMember.role)
        .join(OrganizationMember, OrganizationMember.organization_id == Organization.id)
        .where(OrganizationMember.user_id == user_id, Organization.is_active.is_(True))
        .order_by(Organization.id)
    ).all()
    return [(row[0], row[1]) for row in rows]


def list_org_members(db: Session, org_id: int) -> list[tuple[OrganizationMember, User]]:
    rows = db.execute(
        select(OrganizationMember, User)
        .join(User, User.id == OrganizationMember.user_id)
        .where(OrganizationMember.organization_id == org_id)
        .order_by(OrganizationMember.joined_at, OrganizationMember.id)
    ).all()
    return [(row[0], row[1]) for row in rows]


def upsert_org_member(db: Session, org_id: int, *, target_user_id: int, role: str) -> OrganizationMember:
    db.scalar(select(Organization.id).where(Organization.id == org_id).with_for_update())
    existing = db.scalar(
        select(OrganizationMember)
        .where(OrganizationMember.organization_id == org_id, OrganizationMember.user_id == target_user_id)
        .with_for_update()
    )
    if existing is None:
        member = OrganizationMember(organization_id=org_id, user_id=target_user_id, role=role)
        db.add(member)
        db.flush()
        return member
    if existing.role == "org_admin" and role != "org_admin":
        admin_count = db.scalar(
            select(func.count(OrganizationMember.id)).where(
                OrganizationMember.organization_id == org_id,
                OrganizationMember.role == "org_admin",
            )
        )
        if (admin_count or 0) <= 1:
            raise ValueError("SOLE_ORG_ADMIN")
    existing.role = role
    db.flush()
    return existing


def remove_org_member(db: Session, org_id: int, *, target_user_id: int) -> None:
    db.scalar(select(Organization.id).where(Organization.id == org_id).with_for_update())
    target = db.scalar(
        select(OrganizationMember)
        .where(OrganizationMember.organization_id == org_id, OrganizationMember.user_id == target_user_id)
        .with_for_update()
    )
    if target is None:
        raise LookupError("MEMBER_NOT_FOUND")
    if target.role == "org_admin":
        admin_count = db.scalar(
            select(func.count(OrganizationMember.id)).where(
                OrganizationMember.organization_id == org_id,
                OrganizationMember.role == "org_admin",
            )
        )
        if (admin_count or 0) <= 1:
            raise ValueError("SOLE_ORG_ADMIN")
    db.delete(target)
    db.flush()


def create_org_household(
    db: Session, org_id: int, *, name: str, timezone: str, ios_critical_alerts_enabled: bool
) -> Household:
    # Intentionally NOT adding creator to household_members so org rooms stay isolated from B2C households.
    room = Household(
        organization_id=org_id,
        name=name,
        timezone=timezone,
        ios_critical_alerts_enabled=ios_critical_alerts_enabled,
    )
    db.add(room)
    db.flush()
    return room


def attach_household_to_org(
    db: Session, org_id: int, actor_user_id: int, household_id: int, now: datetime
) -> Household:
    require_member(db, household_id, actor_user_id, owner=True)
    household = db.scalar(select(Household).where(Household.id == household_id).with_for_update())
    if household is None:
        raise LookupError("HOUSEHOLD_NOT_FOUND")
    if household.organization_id is not None and household.organization_id != org_id:
        raise ValueError("HOUSEHOLD_ALREADY_IN_ORG")
    household.organization_id = org_id
    household.updated_at = now
    db.flush()
    return household


def detach_household_from_org(db: Session, org_id: int, household_id: int, now: datetime) -> Household:
    household = db.scalar(
        select(Household).where(Household.id == household_id, Household.organization_id == org_id).with_for_update()
    )
    if household is None:
        raise LookupError("HOUSEHOLD_NOT_FOUND")
    has_family_member = (
        db.scalar(select(HouseholdMember.id).where(HouseholdMember.household_id == household_id).limit(1)) is not None
    )
    has_claimed_hub = (
        db.scalar(select(LumoHub.id).where(LumoHub.household_id == household_id).limit(1)) is not None
    )
    if not has_family_member and has_claimed_hub:
        raise ValueError("ORG_ROOM_HAS_HUB")
    household.organization_id = None
    household.updated_at = now
    db.flush()
    return household


def create_org_invite(
    db: Session,
    org_id: int,
    *,
    invited_email: str,
    role: str,
    invited_by_user_id: int,
    now: datetime,
    ttl_hours: int = 72,
) -> tuple[OrganizationInvite, str]:
    clean_email = invited_email.strip().lower()
    raw_code = code_hash = None
    for _ in range(5):
        candidate = f"LUMO-{secrets.token_hex(4).upper()}"
        cand_hash = sha256_hex(candidate)
        if db.scalar(select(OrganizationInvite.id).where(OrganizationInvite.invite_code_hash == cand_hash)) is None:
            raw_code, code_hash = candidate, cand_hash
            break
    if raw_code is None or code_hash is None:
        raise RuntimeError("INVITE_CODE_GENERATION_FAILED")
    invite = OrganizationInvite(
        organization_id=org_id,
        invited_email=clean_email,
        role=role,
        invite_code_hash=code_hash,
        invited_by_user_id=invited_by_user_id,
        expires_at=now + timedelta(hours=ttl_hours),
    )
    db.add(invite)
    db.flush()
    return invite, raw_code


def accept_org_invite(
    db: Session,
    *,
    invite_code: str,
    user_id: int,
    user_email: str,
    now: datetime,
) -> tuple[Organization, OrganizationMember]:
    code_hash = sha256_hex((invite_code or "").strip().upper())
    invite = db.scalar(select(OrganizationInvite).where(OrganizationInvite.invite_code_hash == code_hash).with_for_update())
    if invite is None or invite.accepted_at is not None:
        raise LookupError("INVITE_NOT_FOUND")
    if invite.expires_at <= now:
        raise ValueError("INVITE_EXPIRED")
    org = db.scalar(select(Organization).where(Organization.id == invite.organization_id, Organization.is_active.is_(True)))
    if org is None:
        raise LookupError("ORG_NOT_FOUND")
    if invite.invited_email.strip().lower() != user_email.strip().lower():
        raise PermissionError("INVITE_EMAIL_MISMATCH")
    invite.accepted_at = now
    member = upsert_org_member(db, org.id, target_user_id=user_id, role=invite.role)
    db.flush()
    return org, member
