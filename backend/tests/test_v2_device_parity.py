"""Backend <-> Frontend v2 device/household data parity & elder conflict tests."""
from __future__ import annotations

import os
import uuid

from app.core.security_v2 import hash_password
from app.crud.v2 import device as device_crud
from app.models.v2 import SafetyIncident
from tests.test_v2_api_flows import api_client, pg_engine  # noqa: F401


def test_hub_band_household_parity_and_elder_conflict(api_client):
    client, TestSession = api_client
    owner_email = f"par-{uuid.uuid4().hex[:8]}@example.com"
    tok = client.post(
        "/api/v2/auth/register",
        json={"email": owner_email, "full_name": "Chu Ho", "password": "Password123!", "platform": "web"},
    ).json()["access_token"]
    oh = {"Authorization": f"Bearer {tok}"}

    hh = client.post("/api/v2/households", json={"name": "Nha Parity", "timezone": "Asia/Ho_Chi_Minh"}, headers=oh).json()
    hh_id = hh["id"]

    # Household quiet hours & neighbor settings persist in GET /households list
    patch_hh = client.patch(
        f"/api/v2/households/{hh_id}",
        json={
            "address": "123 Lê Lợi, Q.1",
            "quiet_hours_enabled": False,
            "quiet_start_time": "22:15",
            "quiet_end_time": "05:45",
            "silence_threshold_hours": 16,
            "neighbor_name": "Co Tu",
            "neighbor_phone": "0909888777",
        },
        headers=oh,
    )
    assert patch_hh.status_code == 200
    hh_list = client.get("/api/v2/households", headers=oh).json()
    matched = next(item for item in hh_list if item["id"] == hh_id)
    assert matched["address"] == "123 Lê Lợi, Q.1"
    assert matched["quiet_hours_enabled"] is False
    assert matched["quiet_start_time"] == "22:15"
    assert matched["quiet_end_time"] == "05:45"
    assert matched["silence_threshold_hours"] == 16
    assert matched["neighbor_name"] == "Co Tu"
    assert matched["neighbor_phone"] == "0909888777"

    elder_a = client.post(f"/api/v2/households/{hh_id}/elders", json={"display_name": "Ba"}, headers=oh).json()
    elder_b = client.post(f"/api/v2/households/{hh_id}/elders", json={"display_name": "Me"}, headers=oh).json()

    serial = f"LH2-{uuid.uuid4().hex[:8].upper()}"
    with TestSession() as db, db.begin():
        hub = device_crud.provision_hub(db, serial_code=serial, secret=os.urandom(32), claim_pin_hash=hash_password("8A7B6C5D"))
        hub.firmware_version = "2.1.4-zero-oled"
        hub.rssi_dbm = -54
        hub_id = hub.id

    assert client.post("/api/v2/hubs/claim", json={"household_id": hh_id, "serial_code": serial, "claim_pin": "8A7B6C5D"}, headers=oh).status_code == 200
    assert client.patch(
        f"/api/v2/hubs/{hub_id}/settings",
        json={"speaker_volume": 65, "led_brightness": 40, "grace_period_sec": 25},
        headers=oh,
    ).status_code == 200

    # Pair Band 1 directly with elder_a
    mac1 = f"AA:BB:CC:{uuid.uuid4().hex[:2].upper()}:{uuid.uuid4().hex[:2].upper()}:11"
    mac2 = f"AA:BB:CC:{uuid.uuid4().hex[:2].upper()}:{uuid.uuid4().hex[:2].upper()}:22"
    b1 = client.post(
        f"/api/v2/hubs/{hub_id}/bands",
        json={"slot_index": 1, "ble_mac": mac1, "wear_mode": "chest_pendant", "elder_profile_id": elder_a["id"]},
        headers=oh,
    )
    assert b1.status_code == 201 and b1.json()["elder_profile_id"] == elder_a["id"]

    # Pairing Band 2 with same elder_a must reject 409 ELDER_ALREADY_ASSIGNED
    dup_pair = client.post(
        f"/api/v2/hubs/{hub_id}/bands",
        json={"slot_index": 2, "ble_mac": mac2, "wear_mode": "wrist_band", "elder_profile_id": elder_a["id"]},
        headers=oh,
    )
    assert dup_pair.status_code == 409 and dup_pair.json()["error"]["code"] == "ELDER_ALREADY_ASSIGNED"

    b2 = client.post(
        f"/api/v2/hubs/{hub_id}/bands",
        json={"slot_index": 2, "ble_mac": mac2, "wear_mode": "wrist_band", "elder_profile_id": elder_b["id"]},
        headers=oh,
    )
    assert b2.status_code == 201

    # Re-assigning Band 2 to elder_a while Band 1 owns elder_a must also reject 409
    dup_patch = client.patch(f"/api/v2/bands/{b2.json()['id']}", json={"elder_profile_id": elder_a["id"]}, headers=oh)
    assert dup_patch.status_code == 409 and dup_patch.json()["error"]["code"] == "ELDER_ALREADY_ASSIGNED"

    # Verify overview returns full hydrated Hub + Band fields
    ov = client.get(f"/api/v2/households/{hh_id}/overview", headers=oh).json()
    assert ov["hub"]["speaker_volume"] == 65
    assert ov["hub"]["led_brightness"] == 40
    assert ov["hub"]["grace_period_sec"] == 25
    assert ov["hub"]["rssi_dbm"] == -54
    assert ov["hub"]["firmware_version"] == "2.1.4-zero-oled"
    assert ov["bands"][0]["elder_profile_id"] == elder_a["id"]
    assert ov["bands"][0]["ble_mac"] == mac1

    # Verify IncidentRead returns resolution_note
    with TestSession() as db, db.begin():
        inc = SafetyIncident(
            household_id=hh_id,
            hub_id=hub_id,
            incident_type="sos_button",
            severity="critical",
            status="open",
        )
        db.add(inc)
        db.flush()
        inc_id = inc.id

    assert client.post(f"/api/v2/incidents/{inc_id}/claim-check", headers=oh).status_code == 200
    res_inc = client.post(
        f"/api/v2/incidents/{inc_id}/resolve",
        json={"status": "resolved", "resolution_note": "Ba đã nghe máy, sức khỏe ổn định"},
        headers=oh,
    )
    assert res_inc.status_code == 200
    assert res_inc.json()["resolution_note"] == "Ba đã nghe máy, sức khỏe ổn định"
    inc_list = client.get(f"/api/v2/households/{hh_id}/incidents", headers=oh).json()
    matched_inc = next(item for item in inc_list if item["id"] == inc_id)
    assert matched_inc["resolution_note"] == "Ba đã nghe máy, sức khỏe ổn định"
