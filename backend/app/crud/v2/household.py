from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.v2 import Household, HouseholdMember, Organization, OrganizationMember

_ORG_ROLES_BY_LEVEL: dict[str, tuple[str, ...]] = {
    "read": ("org_admin", "care_staff", "viewer"),
    "care": ("org_admin", "care_staff"),
    "owner": ("org_admin",),
}


def require_member(db: Session, household_id: int, user_id: int, *, owner: bool = False, lock: bool = False):
    stmt = select(HouseholdMember).where(
        HouseholdMember.household_id == household_id,
        HouseholdMember.user_id == user_id,
    )
    if lock:
        stmt = stmt.with_for_update(read=True)
    result = db.scalar(stmt)
    if result is None or (owner and result.role != "owner"):
        raise PermissionError("HOUSEHOLD_FORBIDDEN")
    return result


def require_household_access(
    db: Session,
    household_id: int,
    user_id: int,
    *,
    level: str = "care",
    allow_org: bool = True,
    lock: bool = False,
) -> tuple[str, HouseholdMember | OrganizationMember]:
    stmt = select(HouseholdMember).where(
        HouseholdMember.household_id == household_id,
        HouseholdMember.user_id == user_id,
    )
    if lock:
        stmt = stmt.with_for_update(read=True)
    member = db.scalar(stmt)
    if member is not None:
        if level == "owner" and member.role != "owner":
            raise PermissionError("HOUSEHOLD_FORBIDDEN")
        return "household", member

    if allow_org:
        allowed_roles = _ORG_ROLES_BY_LEVEL.get(level, ("org_admin", "care_staff"))
        org_stmt = (
            select(OrganizationMember)
            .join(Organization, Organization.id == OrganizationMember.organization_id)
            .join(Household, Household.organization_id == Organization.id)
            .where(
                Household.id == household_id,
                Organization.is_active.is_(True),
                OrganizationMember.user_id == user_id,
                OrganizationMember.role.in_(allowed_roles),
            )
        )
        if lock:
            org_stmt = org_stmt.with_for_update(read=True)
        org_member = db.scalar(org_stmt)
        if org_member is not None:
            return "organization", org_member

    raise PermissionError("HOUSEHOLD_FORBIDDEN")


def create_household(db: Session, user_id: int, *, name: str, timezone: str):
    household = Household(name=name, timezone=timezone)
    db.add(household)
    db.flush()
    db.add(HouseholdMember(household_id=household.id, user_id=user_id, role="owner"))
    db.flush()
    return household


def list_households(db: Session, user_id: int):
    return list(db.scalars(select(Household).join(HouseholdMember).where(
        HouseholdMember.user_id == user_id,
    ).order_by(Household.id)))


def list_accessible_household_ids(db: Session, user_id: int) -> list[int]:
    direct_ids = set(db.scalars(select(HouseholdMember.household_id).where(HouseholdMember.user_id == user_id)))
    org_ids = set(
        db.scalars(
            select(Household.id)
            .join(Organization, Organization.id == Household.organization_id)
            .join(OrganizationMember, OrganizationMember.organization_id == Organization.id)
            .where(Organization.is_active.is_(True), OrganizationMember.user_id == user_id)
        )
    )
    return sorted(direct_ids | org_ids)


def list_authorized_household_users(
    db: Session,
    household_id: int,
    user_ids: set[int] | list[int],
    *,
    owner_only: bool = False,
) -> set[int]:
    candidate_ids = list({int(uid) for uid in user_ids})
    if not candidate_ids:
        return set()
    hh_roles = ("owner",) if owner_only else ("owner", "member")
    direct = set(
        db.scalars(
            select(HouseholdMember.user_id)
            .join(User, User.id == HouseholdMember.user_id)
            .where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id.in_(candidate_ids),
                HouseholdMember.role.in_(hh_roles),
                User.is_active.is_(True),
            )
        )
    )
    org_roles = ("org_admin",) if owner_only else ("org_admin", "care_staff", "viewer")
    org_users = set(
        db.scalars(
            select(OrganizationMember.user_id)
            .join(User, User.id == OrganizationMember.user_id)
            .join(Organization, Organization.id == OrganizationMember.organization_id)
            .join(Household, Household.organization_id == Organization.id)
            .where(
                Household.id == household_id,
                Organization.is_active.is_(True),
                OrganizationMember.user_id.in_(candidate_ids),
                OrganizationMember.role.in_(org_roles),
                User.is_active.is_(True),
            )
        )
    )
    return direct | org_users
