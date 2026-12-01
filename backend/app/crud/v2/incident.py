from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.models.v2 import ElderProfile, LumoBand, LumoHub, SafetyIncident
from .household import require_household_access

class IncidentConflict(Exception):
    pass

def record_incident(db, household_id, *, incident_type, severity, client_event_uuid=None,
                    occurred_at=None, hub_id=None, band_id=None, elder_profile_id=None,
                    ai_class=None, ai_confidence_pct=None):
    """Accept events after Hub authentication or scheduler authorization."""
    if hub_id is not None and db.scalar(select(LumoHub.id).where(
        LumoHub.id == hub_id, LumoHub.household_id == household_id,
    ).with_for_update(read=True)) is None:
        raise LookupError("HUB_NOT_FOUND")
    if band_id is not None and (hub_id is None or db.scalar(select(LumoBand.id).where(
        LumoBand.id == band_id, LumoBand.hub_id == hub_id,
    )) is None):
        raise LookupError("BAND_NOT_FOUND")
    if elder_profile_id is not None and db.scalar(select(ElderProfile.id).where(
        ElderProfile.id == elder_profile_id, ElderProfile.household_id == household_id,
    )) is None:
        raise LookupError("ELDER_NOT_FOUND")
    values = dict(household_id=household_id, client_event_uuid=client_event_uuid,
                  incident_type=incident_type, severity=severity, hub_id=hub_id,
                  band_id=band_id, elder_profile_id=elder_profile_id, ai_class=ai_class,
                  ai_confidence_pct=ai_confidence_pct)
    if occurred_at is not None:
        values["occurred_at"] = occurred_at
    created = db.scalar(insert(SafetyIncident).values(**values).on_conflict_do_nothing()
                        .returning(SafetyIncident))
    if created is not None:
        return created, True
    existing = None
    if client_event_uuid is not None:
        existing = db.scalar(select(SafetyIncident).where(
            SafetyIncident.household_id == household_id,
            SafetyIncident.client_event_uuid == client_event_uuid,
        ))
    if existing is None and incident_type in ("abnormal_silence", "hub_offline", "hub_power_lost"):
        existing = db.scalar(select(SafetyIncident).where(
            SafetyIncident.household_id == household_id,
            SafetyIncident.incident_type == incident_type,
            SafetyIncident.status.in_(("open", "checking")),
        ))
    if existing is None:
        raise IncidentConflict("INCIDENT_EVENT_CONFLICT")
    return existing, False

def _lock_incident(db, household_id, user_id, incident_id):
    require_household_access(db, household_id, user_id, level="care", lock=True)
    incident = db.scalar(select(SafetyIncident).where(
        SafetyIncident.household_id == household_id, SafetyIncident.id == incident_id,
    ).with_for_update().execution_options(populate_existing=True))
    if incident is None:
        raise LookupError("INCIDENT_NOT_FOUND")
    return incident

def claim_incident(db, household_id, user_id, incident_id, now):
    incident = _lock_incident(db, household_id, user_id, incident_id)
    if incident.status == "checking" and incident.checking_by_user_id == user_id:
        return incident
    if incident.status != "open":
        raise IncidentConflict("INCIDENT_ALREADY_CLAIMED")
    incident.status = "checking"
    incident.checking_by_user_id = user_id
    incident.checking_at = now
    db.flush()
    return incident

def resolve_incident(db, household_id, user_id, incident_id, body, now):
    incident = _lock_incident(db, household_id, user_id, incident_id)
    if incident.status != "checking":
        raise IncidentConflict("INCIDENT_NOT_CHECKING")
    incident.status = body.status
    incident.resolved_by_user_id = user_id
    incident.resolved_at = now
    incident.resolution_note = body.resolution_note
    db.flush()
    return incident
