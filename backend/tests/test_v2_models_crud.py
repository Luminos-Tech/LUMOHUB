import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Barrier
from uuid import uuid4

import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import Session

from app.models import user
from app.models import v2
from app.crud.v2 import care, household, incident, session_audit
from app.schemas.v2.care import VoiceUpload
from app.schemas.v2.device import HubClaim, SpeakNow
from app.schemas.v2.incident import IncidentResolve, SafetyEvent


@pytest.fixture
def postgres():
    url = os.environ.get("LUMO_V2_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to a disposable migrated PostgreSQL database")
    engine = create_engine(url)
    yield engine
    engine.dispose()


@pytest.fixture
def family(postgres):
    with Session(postgres) as db, db.begin():
        accounts = [
            user.User(email=f"{uuid4()}@example.com", full_name="Test", password_hash="unused")
            for _ in range(3)
        ]
        db.add_all(accounts)
        db.flush()
        owner, member, outsider = [account.id for account in accounts]
        home = household.create_household(db, owner, name="Test", timezone="UTC")
        db.add(v2.HouseholdMember(household_id=home.id, user_id=member, role="member"))
        return home.id, owner, member, outsider


@pytest.mark.parametrize("name", v2.__all__)
def test_models_match_database(postgres, name):
    table = getattr(v2, name).__table__
    inspector = inspect(postgres)
    columns = inspector.get_columns(table.name)
    assert set(table.columns.keys()) == {column["name"] for column in columns}
    for column in columns:
        model_column = table.c[column["name"]]
        assert model_column.nullable == column["nullable"]
        assert str(model_column.type.compile(dialect=postgres.dialect)) == str(
            column["type"].compile(dialect=postgres.dialect)
        )
        assert (model_column.server_default is not None or model_column.primary_key) == (
            column["default"] is not None
        )
    assert {index.name for index in table.indexes} == {
        index["name"] for index in inspector.get_indexes(table.name)
        if not index.get("duplicates_constraint")
    }
    assert len(inspector.get_check_constraints(table.name)) == sum(
        constraint.__class__.__name__ == "CheckConstraint" for constraint in table.constraints
    )
    assert {tuple(constraint["column_names"]) for constraint in inspector.get_unique_constraints(table.name)} == {
        tuple(constraint.columns.keys()) for constraint in table.constraints
        if constraint.__class__.__name__ == "UniqueConstraint"
    }


def test_contract_examples():
    data = json.loads((Path(__file__).parent / "fixtures/v2_contracts.json").read_text(encoding="utf-8"))
    rest = data["rest"]
    HubClaim.model_validate(rest["POST /api/v2/hubs/claim"]["request"])
    SpeakNow.model_validate(rest["POST /api/v2/hubs/{id}/speak-now"]["request"])
    SafetyEvent.model_validate(next(
        frame for frame in data["websocket"]["/ws/lumo"] if frame["type"] == "safety_event"
    ))


@pytest.mark.parametrize("schema,payload", [
    (VoiceUpload, {"slot_key": "other", "title": "Test"}),
    (IncidentResolve, {"status": "open"}),
    (SpeakNow, {"mode": "voice_slot"}),
])
def test_invalid_payloads(schema, payload):
    with pytest.raises(ValidationError):
        schema.model_validate(payload)


def test_cross_household_rbac(postgres, family):
    home, owner, member, outsider = family
    with Session(postgres) as db, db.begin():
        assert household.require_member(db, home, owner, owner=True).role == "owner"
        with pytest.raises(PermissionError):
            household.require_member(db, home, member, owner=True)
        with pytest.raises(PermissionError):
            care.list_voice_messages(db, home, outsider)


def test_atomic_incident_claim(postgres, family):
    home, owner, member, _ = family
    now = datetime.now(timezone.utc)
    event_id = str(uuid4())
    with Session(postgres) as db, db.begin():
        row, created = incident.record_incident(
            db, home, incident_type="sos_button", severity="critical", client_event_uuid=event_id,
        )
        assert created
        incident_id = row.id
        duplicate, created = incident.record_incident(
            db, home, incident_type="sos_button", severity="critical", client_event_uuid=event_id,
        )
        assert not created and duplicate.id == incident_id

    barrier = Barrier(2)

    def attempt(actor):
        with Session(postgres) as db, db.begin():
            barrier.wait(timeout=5)
            try:
                incident.claim_incident(db, home, actor, incident_id, now)
                return True
            except incident.IncidentConflict:
                return False

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(attempt, (owner, member))) == [False, True]


def test_atomic_checkin(postgres, family):
    home, *_ = family
    now = datetime.now(timezone.utc).replace(hour=15)
    barrier = Barrier(2)

    def record(timestamp):
        with Session(postgres) as db, db.begin():
            barrier.wait(timeout=5)
            care.record_checkin(db, home, timestamp, "hub_button")

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(record, (now, now - timedelta(seconds=1))))
    with Session(postgres) as db:
        row = db.scalars(select(v2.DailyCheckin).where(v2.DailyCheckin.household_id == home)).one()
        assert row.total_interactions == 2
        assert row.first_checkin_at == now - timedelta(seconds=1)
        assert row.last_checkin_at == now


def test_token_family_reuse(postgres, family):
    _, owner, *_ = family
    now = datetime.now(timezone.utc)
    expiry = now + timedelta(days=1)
    token, successor = str(uuid4()), str(uuid4())
    with Session(postgres) as db, db.begin():
        initial = session_audit.create_session(
            db, user_id=owner, token=token, platform="web", expires_at=expiry,
        )
        family_id = initial.family_id
        assert session_audit.rotate_session(
            db, token=token, replacement=successor, now=now, expires_at=expiry,
        ).status == "rotated"
    with Session(postgres) as db, db.begin():
        assert session_audit.rotate_session(
            db, token=token, replacement=str(uuid4()), now=now, expires_at=expiry,
        ).status == "reuse"
    with Session(postgres) as db:
        rows = list(db.scalars(select(v2.UserSessionV2).where(v2.UserSessionV2.family_id == family_id)))
        assert len(rows) == 2 and all(row.revoked_at is not None for row in rows)
        assert db.scalar(select(v2.SecurityAuditLog).where(
            v2.SecurityAuditLog.actor_user_id == owner,
        )).event_code == "REFRESH_TOKEN_REUSE"
