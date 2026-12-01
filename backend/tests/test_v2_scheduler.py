"""PostgreSQL regression tests for v2 reminder and device-alert jobs."""
import os
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models.v2 import CareSchedule, Household, LumoBand, LumoHub
from app.routes.v2._hub_helpers import apply_hub_telemetry
from app.tasks import scheduler_v2


@pytest.fixture
def scheduler_sessions(monkeypatch):
    url = os.environ.get("LUMO_V2_TEST_DATABASE_URL")
    if not url:
        pytest.skip("A migrated PostgreSQL test database is required")
    engine = create_engine(url)
    sessions = sessionmaker(bind=engine)
    monkeypatch.setattr(scheduler_v2, "SessionLocal", sessions)
    yield sessions
    engine.dispose()


def _prepare_household(sessions, now):
    with sessions.begin() as db:
        home = Household(name="Scheduler house", created_at=now - timedelta(days=2), timezone="Asia/Ho_Chi_Minh")
        db.add(home)
        db.flush()
        hub = LumoHub(
            serial_code=f"SCH-{uuid4().hex[:16]}", household_id=home.id, device_secret_enc="test", claim_pin_hash="test",
            claimed_at=home.created_at, last_heartbeat_at=now, is_online=True,
        )
        db.add(hub)
        db.flush()
        return home.id, hub.id


def test_weekday_schedule_claimed_once_and_quiet_hours_respected(scheduler_sessions):
    now = datetime(2026, 11, 30, 5, 15, 30, tzinfo=timezone.utc)
    home_id, hub_id = _prepare_household(scheduler_sessions, now)
    with scheduler_sessions.begin() as db:
        db.add_all([
            CareSchedule(household_id=home_id, title="Monday only", time_of_day="12:15", days_mask=1, schedule_type="medicine"),
            CareSchedule(household_id=home_id, title="Tuesday only", time_of_day="12:15", days_mask=2, schedule_type="medicine"),
        ])
        home = db.get(Household, home_id)
        home.quiet_start_time, home.quiet_end_time = "11:00", "13:00"
    assert not [r for r in scheduler_v2.collect_due_reminders(now) if r.hub_id == hub_id]
    with scheduler_sessions.begin() as db:
        db.get(Household, home_id).quiet_hours_enabled = False
    once = [r.tts_text for r in scheduler_v2.collect_due_reminders(now) if r.hub_id == hub_id]
    assert once == ["Monday only"]
    assert not [r for r in scheduler_v2.collect_due_reminders(now + timedelta(seconds=15)) if r.hub_id == hub_id]


def test_offline_and_low_battery_alerts_do_not_repeat(scheduler_sessions):
    now = datetime(2026, 11, 30, 10, 0, tzinfo=timezone.utc)
    home_id, hub_id = _prepare_household(scheduler_sessions, now - timedelta(minutes=8))
    with scheduler_sessions.begin() as db:
        band = LumoBand(hub_id=hub_id, slot_index=1, ble_mac=":".join(f"{byte:02X}" for byte in uuid4().bytes[:6]), battery_pct=10)
        db.add(band)
    alerts, snapshots = scheduler_v2.collect_device_alerts(now)
    assert {a.incident_type for a in alerts if a.household_id == home_id} == {"hub_offline", "band_battery_low"}
    assert [s["hub"]["is_online"] for s in snapshots if s["household_id"] == home_id] == [False]
    alerts, _ = scheduler_v2.collect_device_alerts(now + timedelta(minutes=1))
    assert not [a for a in alerts if a.household_id == home_id]


def test_band_cumulative_counters_reset_at_household_midnight(scheduler_sessions):
    before = datetime(2026, 11, 30, 16, 58, tzinfo=timezone.utc)
    _, hub_id = _prepare_household(scheduler_sessions, before)
    mac = ":".join(f"{byte:02X}" for byte in uuid4().bytes[:6])
    with scheduler_sessions.begin() as db:
        db.add(LumoBand(hub_id=hub_id, slot_index=1, ble_mac=mac))

    def snapshot(at, steps, minutes):
        with scheduler_sessions.begin() as db:
            hub = db.get(LumoHub, hub_id)
            event = apply_hub_telemetry(db, hub, {"bands": [
                {"slot": 1, "steps": steps, "activity_min": minutes},
            ]}, at)
            band = event["bands"][0]
            return band["steps_today"], band["activity_minutes_today"]

    assert snapshot(before, 800, 21) == (0, 0)
    assert snapshot(before + timedelta(minutes=1), 850, 22) == (50, 1)
    assert snapshot(before + timedelta(minutes=2), 910, 23) == (0, 0)
    assert snapshot(before + timedelta(minutes=3), 945, 24) == (35, 1)
