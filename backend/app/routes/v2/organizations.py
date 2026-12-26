"""B2B organization management, staff RBAC, and room routes (/api/v2/orgs/*)."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.crud.v2.organization import (
    accept_org_invite,
    attach_household_to_org,
    create_org_household,
    create_org_invite,
    create_organization,
    detach_household_from_org,
    list_org_members,
    list_user_organizations,
    remove_org_member,
    require_org_member,
    upsert_org_member,
)
from app.crud.v2.session_audit import append_audit
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import Household, Organization, OrganizationMember
from app.routes.v2._deps import V2ApiError, client_ip, get_current_v2_user, join_fail_limiter, org_create_limiter, org_member_limiter
from app.schemas.v2.household import HouseholdRead
from app.schemas.v2.organization import (
    OrgHouseholdAttach,
    OrgHouseholdCreate,
    OrgInviteCreate,
    OrgInviteRead,
    OrgJoinRequest,
    OrgMemberAdd,
    OrgMemberRead,
    OrganizationCreate,
    OrganizationPatch,
    OrganizationRead,
)

router = APIRouter(prefix="/orgs", tags=["v2-organizations"])


def org_read(org: Organization, role: str | None) -> OrganizationRead:
    return OrganizationRead(
        id=org.id,
        name=org.name,
        slug=org.slug,
        org_type=org.org_type,
        contact_phone=org.contact_phone,
        address=org.address,
        timezone=org.timezone,
        ios_critical_alerts_enabled=bool(org.ios_critical_alerts_enabled),
        is_active=bool(org.is_active),
        my_role=role,
    )


def require_org_or_403(
    db: Session,
    org_id: int,
    user_id: int,
    *,
    allowed_roles: tuple[str, ...] | None = None,
    lock: bool = False,
):
    try:
        return require_org_member(db, org_id, user_id, allowed_roles=allowed_roles, lock=lock)
    except PermissionError as exc:
        raise V2ApiError(403, "ORG_FORBIDDEN", "Bạn không có quyền truy cập tổ chức chăm sóc này.") from exc


@router.post("", response_model=OrganizationRead, status_code=status.HTTP_201_CREATED)
def post_organization(
    body: OrganizationCreate,
    request: Request,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    if not org_create_limiter.allow(f"org_create:{user.id}:{client_ip(request)}", 10, 900.0):
        raise V2ApiError(429, "RATE_LIMITED", "Tạo tổ chức quá nhanh, vui lòng đợi 15 phút.")
    try:
        org = create_organization(
            db,
            user.id,
            name=body.name.strip(),
            slug=body.slug.strip().lower(),
            org_type=body.org_type,
            contact_phone=body.contact_phone,
            address=body.address,
            timezone=body.timezone.strip(),
            ios_critical_alerts_enabled=body.ios_critical_alerts_enabled,
        )
        append_audit(db, "ORG_CREATED", actor_user_id=user.id, metadata={"organization_id": org.id, "slug": org.slug})
        db.commit()
    except ValueError as exc:
        raise V2ApiError(409, "ORG_SLUG_EXISTS", "Mã định danh tổ chức này đã tồn tại.") from exc
    except IntegrityError as exc:
        db.rollback()
        raise V2ApiError(409, "ORG_SLUG_EXISTS", "Mã định danh tổ chức này đã tồn tại.") from exc
    db.refresh(org)
    return org_read(org, "org_admin")


@router.get("", response_model=list[OrganizationRead])
def get_organizations(user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    return [org_read(org, role) for org, role in list_user_organizations(db, user.id)]


@router.get("/{org_id}", response_model=OrganizationRead)
def get_organization(org_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    org, member = require_org_or_403(db, org_id, user.id)
    return org_read(org, member.role)


@router.patch("/{org_id}", response_model=OrganizationRead)
def patch_organization(
    org_id: int,
    body: OrganizationPatch,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    org, member = require_org_or_403(db, org_id, user.id, allowed_roles=("org_admin",), lock=True)
    updates = body.model_dump(exclude_unset=True)
    if updates.get("is_active") is False:
        has_rooms = db.scalar(select(Household.id).where(Household.organization_id == org_id).limit(1)) is not None
        if has_rooms:
            raise V2ApiError(409, "ORG_HAS_ATTACHED_HOUSEHOLDS", "Vui lòng tách toàn bộ phòng trước khi tạm ngưng tổ chức.")
    for field, value in updates.items():
        setattr(org, field, value.strip() if isinstance(value, str) else value)
    org.updated_at = datetime.now(timezone.utc)
    append_audit(
        db,
        "ORG_UPDATED",
        actor_user_id=user.id,
        metadata={"organization_id": org.id, "fields": sorted(updates.keys())},
    )
    db.commit()
    db.refresh(org)
    return org_read(org, member.role)


@router.get("/{org_id}/members", response_model=list[OrgMemberRead])
def get_members(org_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_org_or_403(db, org_id, user.id)
    return [
        OrgMemberRead(user_id=u.id, email=u.email, full_name=u.full_name, role=m.role, joined_at=m.joined_at)
        for m, u in list_org_members(db, org_id)
    ]


@router.post("/{org_id}/members", response_model=OrgMemberRead)
def add_or_update_member(
    org_id: int,
    body: OrgMemberAdd,
    request: Request,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    require_org_or_403(db, org_id, user.id, allowed_roles=("org_admin",))
    if not org_member_limiter.allow(f"org_mem:{user.id}:{client_ip(request)}", 15, 900.0):
        raise V2ApiError(429, "RATE_LIMITED", "Thao tác quá nhanh, vui lòng thử lại sau.")
    stmt = select(User).join(OrganizationMember, OrganizationMember.user_id == User.id).where(
        OrganizationMember.organization_id == org_id, User.is_active.is_(True)
    )
    if body.user_id is not None:
        target_user = db.scalar(stmt.where(User.id == body.user_id))
    else:
        target_user = db.scalar(stmt.where(User.email == (body.email or "").strip().lower()))
    if target_user is None:
        raise V2ApiError(404, "USER_NOT_FOUND", "Không tìm thấy nhân sự trong tổ chức; vui lòng gửi lời mời tham gia.")
    try:
        member = upsert_org_member(db, org_id, target_user_id=target_user.id, role=body.role)
    except ValueError as exc:
        raise V2ApiError(409, "SOLE_ORG_ADMIN", "Tổ chức phải có ít nhất một quản trị viên.") from exc
    append_audit(db, "ORG_MEMBER_UPSERTED", actor_user_id=user.id, metadata={"organization_id": org_id, "target_user_id": target_user.id, "role": body.role})
    db.commit()
    db.refresh(member)
    return OrgMemberRead(user_id=target_user.id, email=target_user.email, full_name=target_user.full_name, role=member.role, joined_at=member.joined_at)


@router.post("/{org_id}/invites", response_model=OrgInviteRead, status_code=status.HTTP_201_CREATED)
def create_invite_for_org(
    org_id: int, body: OrgInviteCreate, request: Request, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)
):
    require_org_or_403(db, org_id, user.id, allowed_roles=("org_admin",))
    if not org_member_limiter.allow(f"org_inv:{user.id}:{client_ip(request)}", 15, 900.0):
        raise V2ApiError(429, "RATE_LIMITED", "Thao tác quá nhanh, vui lòng thử lại sau.")
    invite, raw_code = create_org_invite(db, org_id, invited_email=str(body.email), role=body.role, invited_by_user_id=user.id, now=datetime.now(timezone.utc))
    append_audit(db, "ORG_INVITE_CREATED", actor_user_id=user.id, metadata={"organization_id": org_id, "role": body.role})
    db.commit()
    return OrgInviteRead(id=invite.id, organization_id=org_id, invited_email=invite.invited_email, role=invite.role, invite_code=raw_code, expires_at=invite.expires_at)


def _record_org_join_fail(user_rl: str, ip_rl: str) -> None:
    join_fail_limiter.allow(user_rl, 5, 900.0, record=True)
    join_fail_limiter.allow(ip_rl, 10, 900.0, record=True)


@router.post("/join", response_model=OrganizationRead)
def join_org_via_invite(body: OrgJoinRequest, request: Request, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    user_rl, ip_rl = f"org_join:u:{user.id}", f"org_join:ip:{client_ip(request)}"
    if not join_fail_limiter.allow(user_rl, 5, 900.0, record=False) or not join_fail_limiter.allow(ip_rl, 10, 900.0, record=False):
        raise V2ApiError(429, "RATE_LIMITED", "Thử quá nhiều lần, vui lòng đợi 15 phút.")
    try:
        org, member = accept_org_invite(
            db, invite_code=body.invite_code, user_id=user.id, user_email=user.email, now=datetime.now(timezone.utc)
        )
    except LookupError as exc:
        _record_org_join_fail(user_rl, ip_rl)
        raise V2ApiError(404, "ORG_INVITE_NOT_FOUND", "Mã mời tổ chức không hợp lệ hoặc đã được sử dụng.") from exc
    except ValueError as exc:
        _record_org_join_fail(user_rl, ip_rl)
        if str(exc) == "SOLE_ORG_ADMIN":
            raise V2ApiError(409, "SOLE_ORG_ADMIN", "Quản trị viên duy nhất không thể đổi vai trò.") from exc
        raise V2ApiError(400, "ORG_INVITE_EXPIRED", "Mã mời tổ chức đã hết hạn.") from exc
    except PermissionError as exc:
        _record_org_join_fail(user_rl, ip_rl)
        raise V2ApiError(403, "ORG_INVITE_EMAIL_MISMATCH", "Tài khoản này không khớp email được mời vào tổ chức.") from exc
    append_audit(db, "ORG_INVITE_ACCEPTED", actor_user_id=user.id, metadata={"organization_id": org.id, "role": member.role})
    db.commit()
    return org_read(org, member.role)


@router.delete("/{org_id}/members/{uid}")
def delete_member(org_id: int, uid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    allowed = None if uid == user.id else ("org_admin",)
    require_org_or_403(db, org_id, user.id, allowed_roles=allowed, lock=True)
    try:
        remove_org_member(db, org_id, target_user_id=uid)
    except LookupError as exc:
        raise V2ApiError(404, "MEMBER_NOT_FOUND", "Không tìm thấy nhân sự trong tổ chức.") from exc
    except ValueError as exc:
        raise V2ApiError(409, "SOLE_ORG_ADMIN", "Quản trị viên duy nhất phải chuyển quyền trước khi rời tổ chức.") from exc
    append_audit(
        db,
        "ORG_MEMBER_REMOVED",
        actor_user_id=user.id,
        metadata={"organization_id": org_id, "removed_user_id": uid},
    )
    db.commit()
    return {"status": "removed"}


@router.get("/{org_id}/households", response_model=list[HouseholdRead])
def list_org_households(org_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_org_or_403(db, org_id, user.id)
    return list(db.scalars(select(Household).where(Household.organization_id == org_id).order_by(Household.id)))


@router.post("/{org_id}/households", response_model=HouseholdRead, status_code=status.HTTP_201_CREATED)
def post_org_household(
    org_id: int,
    body: OrgHouseholdCreate,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    require_org_or_403(db, org_id, user.id, allowed_roles=("org_admin",))
    room = create_org_household(
        db,
        org_id,
        name=body.name.strip(),
        timezone=body.timezone.strip(),
        ios_critical_alerts_enabled=body.ios_critical_alerts_enabled,
    )
    append_audit(db, "ORG_HOUSEHOLD_CREATED", actor_user_id=user.id, household_id=room.id, metadata={"organization_id": org_id})
    db.commit()
    db.refresh(room)
    return room


@router.post("/{org_id}/households/attach", response_model=HouseholdRead)
def attach_org_household(
    org_id: int,
    body: OrgHouseholdAttach,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    require_org_or_403(db, org_id, user.id, allowed_roles=("org_admin",))
    try:
        room = attach_household_to_org(db, org_id, user.id, body.household_id, datetime.now(timezone.utc))
    except PermissionError as exc:
        raise V2ApiError(403, "HOUSEHOLD_FORBIDDEN", "Chỉ chủ hộ gia đình mới có thể liên kết phòng với tổ chức.") from exc
    except LookupError as exc:
        raise V2ApiError(404, "HOUSEHOLD_NOT_FOUND", "Không tìm thấy hộ gia đình.") from exc
    except ValueError as exc:
        raise V2ApiError(409, "HOUSEHOLD_ALREADY_IN_ORG", "Hộ gia đình này đã thuộc một tổ chức khác.") from exc
    append_audit(db, "ORG_HOUSEHOLD_ATTACHED", actor_user_id=user.id, household_id=room.id, metadata={"organization_id": org_id})
    db.commit()
    db.refresh(room)
    return room


@router.delete("/{org_id}/households/{household_id}")
def detach_org_household(
    org_id: int,
    household_id: int,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    require_org_or_403(db, org_id, user.id, allowed_roles=("org_admin",))
    try:
        room = detach_household_from_org(db, org_id, household_id, datetime.now(timezone.utc))
    except LookupError as exc:
        raise V2ApiError(404, "HOUSEHOLD_NOT_FOUND", "Không tìm thấy phòng trong tổ chức này.") from exc
    except ValueError as exc:
        raise V2ApiError(409, "ORG_ROOM_HAS_HUB", "Vui lòng hủy ghép nối thiết bị Hub trước khi tách phòng.") from exc
    append_audit(db, "ORG_HOUSEHOLD_DETACHED", actor_user_id=user.id, household_id=room.id, metadata={"organization_id": org_id})
    db.commit()
    return {"status": "detached"}
