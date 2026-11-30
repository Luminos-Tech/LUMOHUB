"""Atomic B2B organization dashboard aggregation and incident triage CRUD."""
from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.crud.v2.incident import IncidentConflict
from app.models.user import User
from app.models.v2 import DailyCheckin, Household, LumoHub, SafetyIncident
from app.schemas.v2.device import OFFLINE_THRESHOLD_SECONDS
from app.schemas.v2.organization import OrgRoomSummary


def build_org_room_summaries(
    db: Session, org_id: int, now: datetime
) -> tuple[list[OrgRoomSummary], int, int, int, int]:
    rooms = list(db.scalars(select(Household).where(Household.organization_id == org_id).order_by(Household.id)))
    if not rooms:
        return [], 0, 0, 0, 0
    hh_ids = [r.id for r in rooms]
    hubs_by_hh = {h.household_id: h for h in db.scalars(select(LumoHub).where(LumoHub.household_id.in_(hh_ids)))}
    active_incidents = list(
        db.scalars(
            select(SafetyIncident).where(
                SafetyIncident.household_id.in_(hh_ids),
                SafetyIncident.status.in_(("open", "checking")),
            )
        )
    )
    inc_by_hh: dict[int, list[SafetyIncident]] = {}
    for inc in active_incidents:
        inc_by_hh.setdefault(inc.household_id, []).append(inc)

    min_day = now.date() - timedelta(days=1)
    checkins = list(
        db.scalars(
            select(DailyCheckin).where(DailyCheckin.household_id.in_(hh_ids), DailyCheckin.checkin_date >= min_day)
        )
    )
    checkin_map = {(c.household_id, c.checkin_date): c for c in checkins}

    summaries: list[OrgRoomSummary] = []
    online_hubs = open_total = checking_total = checked_in_rooms = 0
    for hh in rooms:
        hub = hubs_by_hh.get(hh.id)
        is_online = bool(hub and hub.is_online)
        if is_online and hub and hub.last_heartbeat_at is not None:
            if (now - hub.last_heartbeat_at).total_seconds() > OFFLINE_THRESHOLD_SECONDS:
                is_online = False
        if is_online:
            online_hubs += 1

        hh_incs = inc_by_hh.get(hh.id, [])
        open_total += sum(1 for i in hh_incs if i.status == "open")
        checking_total += sum(1 for i in hh_incs if i.status == "checking")

        local_today = now.astimezone(ZoneInfo(hh.timezone)).date()
        today_ci = checkin_map.get((hh.id, local_today))
        if today_ci is not None:
            checked_in_rooms += 1

        alert_incs = [
            i for i in hh_incs if i.incident_type in ("critical_fall", "soft_fall", "sos_button", "abnormal_silence")
        ]
        if any(i.status == "checking" for i in alert_incs):
            hero_state = "CHECKING_BY_MEMBER"
        elif alert_incs:
            hero_state = "CRITICAL_ALERT"
        elif not is_online:
            hero_state = "HUB_OFFLINE"
        elif today_ci is not None:
            hero_state = "SAFE_CHECKED_IN"
        else:
            hero_state = "PENDING_CHECKIN"

        summaries.append(
            OrgRoomSummary(
                household_id=hh.id,
                name=hh.name,
                timezone=hh.timezone,
                ios_critical_alerts_enabled=bool(hh.ios_critical_alerts_enabled),
                hero_state=hero_state,
                hub_serial_code=hub.serial_code if hub else None,
                hub_is_online=is_online,
                open_incidents_count=len(hh_incs),
                last_checkin_at=today_ci.last_checkin_at if today_ci else (hub.last_checkin_at if hub else None),
            )
        )
    return summaries, online_hubs, open_total, checking_total, checked_in_rooms


def list_org_incidents(db: Session, org_id: int, *, status_filter: str | None = None):
    stmt = (
        select(SafetyIncident, Household.name)
        .join(Household, Household.id == SafetyIncident.household_id)
        .where(Household.organization_id == org_id)
    )
    if status_filter is not None:
        stmt = stmt.where(SafetyIncident.status == status_filter)
    rows = db.execute(stmt.order_by(SafetyIncident.created_at.desc()).limit(200)).all()
    checker_ids = {inc.checking_by_user_id for inc, _ in rows if inc.checking_by_user_id is not None}
    checkers = (
        {u.id: u.full_name for u in db.scalars(select(User).where(User.id.in_(checker_ids)))} if checker_ids else {}
    )
    return [(inc, hh_name, checkers.get(inc.checking_by_user_id)) for inc, hh_name in rows]


def _lock_org_incident(db: Session, org_id: int, incident_id: int) -> tuple[SafetyIncident, str]:
    row = db.execute(
        select(SafetyIncident, Household.name)
        .join(Household, Household.id == SafetyIncident.household_id)
        .where(SafetyIncident.id == incident_id, Household.organization_id == org_id)
        .with_for_update(of=SafetyIncident)
        .execution_options(populate_existing=True)
    ).first()
    if row is None:
        raise LookupError("INCIDENT_NOT_FOUND")
    return row[0], row[1]


def claim_org_incident(db: Session, org_id: int, user_id: int, incident_id: int, now: datetime) -> tuple[SafetyIncident, str]:
    inc, hh_name = _lock_org_incident(db, org_id, incident_id)
    if inc.status == "checking" and inc.checking_by_user_id == user_id:
        return inc, hh_name
    if inc.status != "open":
        raise IncidentConflict("INCIDENT_ALREADY_CLAIMED")
    inc.status = "checking"
    inc.checking_by_user_id = user_id
    inc.checking_at = now
    db.flush()
    return inc, hh_name


def resolve_org_incident(
    db: Session, org_id: int, user_id: int, incident_id: int, *, status: str, resolution_note: str | None, now: datetime
) -> tuple[SafetyIncident, str]:
    inc, hh_name = _lock_org_incident(db, org_id, incident_id)
    if inc.status != "checking":
        raise IncidentConflict("INCIDENT_NOT_CHECKING")
    inc.status = status
    inc.resolved_by_user_id = user_id
    inc.resolved_at = now
    inc.resolution_note = resolution_note
    db.flush()
    return inc, hh_name
