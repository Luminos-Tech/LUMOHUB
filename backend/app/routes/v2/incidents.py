"""Safety incident listing, atomic claim-check, and resolve routes (/api/v2/incidents/*)."""
from __future__ import annotations

from datetime import datetime, timezone
import asyncio

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.crud.v2.household import require_household_access
from app.crud.v2.incident import IncidentConflict, claim_incident, resolve_incident
from app.crud.v2.session_audit import append_audit
from app.db.session import get_db
from app.models.user import User
from app.models.v2 import SafetyIncident
from app.routes.v2._deps import V2ApiError, get_current_v2_user, require_household_access_or_403
from app.schemas.v2.incident import IncidentRead, IncidentResolve
from app.services.v2.ws_manager_v2 import ws_manager_v2

router = APIRouter(tags=["v2-incidents"])


def _load_incident_for_care(db: Session, iid: int, user_id: int) -> SafetyIncident:
    target = db.get(SafetyIncident, iid)
    if target is None:
        raise V2ApiError(404, "INCIDENT_NOT_FOUND", "Không tìm thấy sự cố.")
    try:
        require_household_access(db, target.household_id, user_id, level="read")
    except PermissionError as exc:
        raise V2ApiError(404, "INCIDENT_NOT_FOUND", "Không tìm thấy sự cố.") from exc
    require_household_access_or_403(db, target.household_id, user_id, level="care")
    return target


@router.get("/households/{household_id}/incidents", response_model=list[IncidentRead])
def list_incidents(household_id: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    require_household_access_or_403(db, household_id, user.id, level="read")
    return list(
        db.scalars(
            select(SafetyIncident)
            .where(SafetyIncident.household_id == household_id)
            .order_by(SafetyIncident.created_at.desc())
            .limit(100)
        )
    )


def _claim_incident_sync(db: Session, iid: int, user_id: int) -> SafetyIncident:
    target = _load_incident_for_care(db, iid, user_id)
    now = datetime.now(timezone.utc)
    try:
        inc = claim_incident(db, target.household_id, user_id, iid, now)
    except PermissionError as exc:
        raise V2ApiError(403, "HOUSEHOLD_FORBIDDEN", "Bạn không thuộc hộ gia đình này.") from exc
    except LookupError as exc:
        raise V2ApiError(404, "INCIDENT_NOT_FOUND", "Không tìm thấy sự cố.") from exc
    except IncidentConflict as exc:
        latest = db.get(SafetyIncident, iid)
        checker = db.get(User, latest.checking_by_user_id) if latest and latest.checking_by_user_id else None
        who = checker.full_name if checker else "Người thân khác"
        raise V2ApiError(409, "INCIDENT_ALREADY_CLAIMED", f"{who} đang kiểm tra sự cố này.") from exc

    append_audit(
        db,
        "INCIDENT_CLAIMED",
        actor_user_id=user_id,
        household_id=inc.household_id,
        hub_id=inc.hub_id,
        metadata={"incident_id": inc.id},
    )
    db.commit()
    db.refresh(inc)
    return inc


@router.post("/incidents/{iid}/claim-check", response_model=IncidentRead)
async def claim_check_incident(iid: int, user: User = Depends(get_current_v2_user), db: Session = Depends(get_db)):
    inc = await asyncio.to_thread(_claim_incident_sync, db, iid, user.id)
    await ws_manager_v2.broadcast_household(
        inc.household_id,
        {
            "type": "incident.checking",
            "household_id": inc.household_id,
            "incident_id": inc.id,
            "status": inc.status,
            "by": user.full_name,
        },
    )
    return inc


def _resolve_incident_sync(db: Session, iid: int, body: IncidentResolve, user_id: int) -> tuple[SafetyIncident, int | None, int]:
    target = _load_incident_for_care(db, iid, user_id)
    now = datetime.now(timezone.utc)
    try:
        inc = resolve_incident(db, target.household_id, user_id, iid, body, now)
    except PermissionError as exc:
        raise V2ApiError(403, "HOUSEHOLD_FORBIDDEN", "Bạn không thuộc hộ gia đình này.") from exc
    except LookupError as exc:
        raise V2ApiError(404, "INCIDENT_NOT_FOUND", "Không tìm thấy sự cố.") from exc
    except IncidentConflict as exc:
        raise V2ApiError(409, "INCIDENT_NOT_CHECKING", "Cần nhấn 'Tôi đang kiểm tra' trước khi xác nhận an toàn.") from exc

    append_audit(
        db,
        "INCIDENT_RESOLVED",
        actor_user_id=user_id,
        household_id=inc.household_id,
        hub_id=inc.hub_id,
        metadata={"incident_id": inc.id, "status": inc.status},
    )
    hub_id = inc.hub_id
    household_id = inc.household_id
    db.commit()
    db.refresh(inc)
    return inc, hub_id, household_id


@router.post("/incidents/{iid}/resolve", response_model=IncidentRead)
async def resolve_safety_incident(
    iid: int,
    body: IncidentResolve,
    user: User = Depends(get_current_v2_user),
    db: Session = Depends(get_db),
):
    inc, hub_id, household_id = await asyncio.to_thread(_resolve_incident_sync, db, iid, body, user.id)

    if hub_id is not None:
        await ws_manager_v2.send_to_hub(hub_id, {"type": "clear_alarm"})
    await ws_manager_v2.broadcast_household(
        household_id,
        {
            "type": "incident.resolved",
            "household_id": household_id,
            "incident_id": inc.id,
            "status": inc.status,
        },
    )
    return inc
