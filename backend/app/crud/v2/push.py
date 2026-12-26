"""CRUD operations for mobile push token registration and deactivation."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Sequence
from uuid import UUID

from sqlalchemy import delete, or_, select, update
from sqlalchemy.dialects.postgresql import insert

from app.models.push_subscription import PushSubscription
from app.models.user import User
from app.models.v2 import Household, HouseholdMember, MobilePushToken, Organization, OrganizationMember, UserSessionV2


MAX_PUSH_TOKENS_PER_USER = 10


def upsert_mobile_push_token(
    db,
    *,
    user_id: int,
    session_family_id: UUID,
    platform: str,
    push_token: str,
    token_provider: str,
    device_name: str | None,
    now: datetime,
) -> MobilePushToken:
    db.scalar(select(User.id).where(User.id == user_id).with_for_update())
    existing_ids = list(
        db.scalars(
            select(MobilePushToken.id)
            .where(
                MobilePushToken.user_id == user_id,
                MobilePushToken.is_active.is_(True),
                MobilePushToken.push_token != push_token,
            )
            .order_by(MobilePushToken.updated_at.desc(), MobilePushToken.id.desc())
        )
    )
    excess_ids = existing_ids[MAX_PUSH_TOKENS_PER_USER - 1 :]
    if excess_ids:
        db.execute(delete(MobilePushToken).where(MobilePushToken.id.in_(excess_ids)))
    stmt = (
        insert(MobilePushToken)
        .values(
            user_id=user_id,
            session_family_id=session_family_id,
            platform=platform,
            push_token=push_token,
            token_provider=token_provider,
            device_name=device_name,
            is_active=True,
            updated_at=now,
        )
        .on_conflict_do_update(
            index_elements=[MobilePushToken.push_token],
            set_={
                "user_id": user_id,
                "session_family_id": session_family_id,
                "platform": platform,
                "token_provider": token_provider,
                "device_name": device_name,
                "is_active": True,
                "updated_at": now,
            },
            where=or_(MobilePushToken.user_id == user_id, MobilePushToken.is_active.is_(False)),
        )
        .returning(MobilePushToken)
    )
    row = db.scalar(stmt)
    if row is None:
        raise PermissionError("PUSH_TOKEN_CONFLICT")
    db.flush()
    return row


def delete_mobile_push_token(db, *, user_id: int, push_token: str) -> bool:
    result = db.execute(
        delete(MobilePushToken).where(
            MobilePushToken.push_token == push_token,
            MobilePushToken.user_id == user_id,
        )
    )
    db.flush()
    return bool(result.rowcount)


def list_active_household_push_tokens(db, household_id: int) -> list[MobilePushToken]:
    active_session = (
        select(UserSessionV2.id)
        .where(
            UserSessionV2.user_id == MobilePushToken.user_id,
            UserSessionV2.family_id == MobilePushToken.session_family_id,
            UserSessionV2.revoked_at.is_(None),
            UserSessionV2.expires_at > datetime.now(timezone.utc),
        )
        .exists()
    )
    family_stmt = (
        select(MobilePushToken)
        .join(HouseholdMember, HouseholdMember.user_id == MobilePushToken.user_id)
        .join(User, User.id == HouseholdMember.user_id)
        .where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.role.in_(("owner", "member")),
            User.is_active.is_(True),
            MobilePushToken.is_active.is_(True),
            active_session,
        )
    )
    by_id: dict[int, MobilePushToken] = {row.id: row for row in db.scalars(family_stmt)}
    household = db.get(Household, household_id)
    if household is not None and household.organization_id is not None:
        org_stmt = (
            select(MobilePushToken)
            .join(OrganizationMember, OrganizationMember.user_id == MobilePushToken.user_id)
            .join(Organization, Organization.id == OrganizationMember.organization_id)
            .join(User, User.id == OrganizationMember.user_id)
            .where(
                OrganizationMember.organization_id == household.organization_id,
                Organization.is_active.is_(True),
                OrganizationMember.role.in_(("org_admin", "care_staff")),
                User.is_active.is_(True),
                MobilePushToken.is_active.is_(True),
                active_session,
            )
        )
        for row in db.scalars(org_stmt):
            by_id.setdefault(row.id, row)
    return list(by_id.values())


def deactivate_mobile_push_tokens(
    db,
    token_ids: Sequence[int],
    now: datetime,
) -> int:
    ids = list(dict.fromkeys(token_ids))
    if not ids:
        return 0
    result = db.execute(
        update(MobilePushToken)
        .where(MobilePushToken.id.in_(ids))
        .values(is_active=False, updated_at=now)
    )
    db.flush()
    return int(result.rowcount or 0)


def deactivate_session_push_targets(
    db,
    *,
    user_id: int,
    family_ids: Sequence[UUID] | None = None,
    now: datetime,
) -> None:
    if family_ids is None:
        db.execute(delete(PushSubscription).where(PushSubscription.user_id == user_id))
        db.execute(
            update(MobilePushToken)
            .where(MobilePushToken.user_id == user_id, MobilePushToken.is_active.is_(True))
            .values(is_active=False, updated_at=now)
        )
        return
    fids = list(dict.fromkeys(family_ids))
    if not fids:
        return
    db.execute(
        delete(PushSubscription).where(
            PushSubscription.user_id == user_id,
            PushSubscription.session_family_id.in_(fids),
        )
    )
    db.execute(
        update(MobilePushToken)
        .where(
            MobilePushToken.user_id == user_id,
            MobilePushToken.session_family_id.in_(fids),
            MobilePushToken.is_active.is_(True),
        )
        .values(is_active=False, updated_at=now)
    )
