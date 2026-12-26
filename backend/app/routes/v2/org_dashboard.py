"""B2B organization dashboard and safety incident triage routes (/api/v2/orgs/{org_id}/...)."""
from __future__ import annotations

from datetime import datetime, timezone
import asyncio

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.crud.v2.incident import IncidentConflict
from app.crud.v2.organization_ops import (
    build_org_room_summaries,
    claim_org_incident,
    list_org_incidents,
    resolve_org_incident,
)
from app.crud.v2.session_audit import append_audit
from app.db.session import get_db
from app.models.user import User
from app.routes.v2._deps import V2ApiError, get_current_v2_user
from app.routes.v2.organizations import org_read, require_org_or_403
from app.schemas.v2.incident import IncidentResolve
from app.schemas.v2.organization import OrgDashboardRead, OrgIncidentRead
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(prefix="/orgs", tags=["v2-organizations"])


def _to_org_incident(inc, hh_name: str, checker_name: str | None) -> OrgIncidentRead:
    return OrgIncidentRead(
        id=inc.id,
        household_id=inc.household_id,
        household_name=hh_name,
        incident_type=inc.incident_type,
        severity=inc.severity,
        status=inc.status,
        occurred_at=inc.occurred_at,
        checking_by_user_id=inc.checking_by_user_id,
        checking_by_name=checker_name,
        resolved_at=inc.resolved_at,
    )


@router.get("/{org_id}/dashboard", response_model=OrgDashboardRead)
def get_org_dashboard(org_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    org, member = require_org_or_403(db, org_id, user.id)
    now = datetime.now(timezone.utc)
    rooms, online_hubs, open_incs, checking_incs, checked_in_rooms = build_org_room_summaries(db, org_id, now)
    return OrgDashboardRead(
        organization=org_read(org, member.role),
        total_rooms=len(rooms),
        online_hubs=online_hubs,
        open_incidents=open_incs,
        checking_incidents=checking_incs,
        checked_in_today_rooms=checked_in_rooms,
        rooms=rooms,
    )


@router.get("/{org_id}/incidents", response_model=list[OrgIncidentRead])
def get_org_incidents(
    org_id: int,
    status_filter: str | None = Query(None, pattern=r"^(open|checking|resolved|false_alarm)$"),
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    require_org_or_403(db, org_id, user.id)
    rows = list_org_incidents(db, org_id, status_filter=status_filter)
    return [_to_org_incident(inc, hh_name, checker_name) for inc, hh_name, checker_name in rows]


def _claim_org_incident_sync(db: Session, org_id: int, iid: int, user_id: int) -> tuple[OrgIncidentRead | object, str]:
    require_org_or_403(db, org_id, user_id, allowed_roles=("org_admin", "care_staff"))
    try:
        inc, hh_name = claim_org_incident(db, org_id, user_id, iid, datetime.now(timezone.utc))
    except LookupError as exc:
        raise V2ApiError(404, "INCIDENT_NOT_FOUND", "Không tìm thấy sự cố trong tổ chức này.") from exc
    except IncidentConflict as exc:
        raise V2ApiError(409, "INCIDENT_ALREADY_CLAIMED", "Sự cố này đang được nhân sự khác kiểm tra.") from exc
    append_audit(
        db,
        "ORG_INCIDENT_CLAIMED",
        actor_user_id=user_id,
        household_id=inc.household_id,
        hub_id=inc.hub_id,
        metadata={"organization_id": org_id, "incident_id": inc.id},
    )
    db.commit()
    db.refresh(inc)
    return inc, hh_name


@router.post("/{org_id}/incidents/{iid}/claim-check", response_model=OrgIncidentRead)
async def claim_org_safety_incident(
    org_id: int,
    iid: int,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    inc, hh_name = await asyncio.to_thread(_claim_org_incident_sync, db, org_id, iid, user.id)
    await ws_manager_v2.broadcast_household(
        inc.household_id,
        {"type": "incident.checking", "household_id": inc.household_id, "incident_id": inc.id, "status": inc.status, "by": user.full_name},
    )
    return _to_org_incident(inc, hh_name, user.full_name)


def _resolve_org_incident_sync(
    db: Session, org_id: int, iid: int, body: IncidentResolve, user_id: int
) -> tuple[object, str, int | None, int, str | None]:
    require_org_or_403(db, org_id, user_id, allowed_roles=("org_admin", "care_staff"))
    try:
        inc, hh_name = resolve_org_incident(
            db, org_id, user_id, iid, status=body.status, resolution_note=body.resolution_note, now=datetime.now(timezone.utc)
        )
    except LookupError as exc:
        raise V2ApiError(404, "INCIDENT_NOT_FOUND", "Không tìm thấy sự cố trong tổ chức này.") from exc
    except IncidentConflict as exc:
        raise V2ApiError(409, "INCIDENT_NOT_CHECKING", "Cần tiếp nhận kiểm tra trước khi xác nhận an toàn.") from exc
    append_audit(
        db,
        "ORG_INCIDENT_RESOLVED",
        actor_user_id=user_id,
        household_id=inc.household_id,
        hub_id=inc.hub_id,
        metadata={"organization_id": org_id, "incident_id": inc.id, "status": inc.status},
    )
    hub_id, household_id = inc.hub_id, inc.household_id
    db.commit()
    db.refresh(inc)
    checker = db.get(User, inc.checking_by_user_id) if inc.checking_by_user_id else None
    checker_name = checker.full_name if checker else None
    return inc, hh_name, hub_id, household_id, checker_name


@router.post("/{org_id}/incidents/{iid}/resolve", response_model=OrgIncidentRead)
async def resolve_org_safety_incident(
    org_id: int,
    iid: int,
    body: IncidentResolve,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    inc, hh_name, hub_id, household_id, checker_name = await asyncio.to_thread(
        _resolve_org_incident_sync, db, org_id, iid, body, user.id
    )
    if hub_id is not None:
        await ws_manager_v2.send_to_hub(hub_id, {"type": "clear_alarm"})
    await ws_manager_v2.broadcast_household(
        household_id,
        {"type": "incident.resolved", "household_id": household_id, "incident_id": inc.id, "status": inc.status},
    )
    return _to_org_incident(inc, hh_name, checker_name)
