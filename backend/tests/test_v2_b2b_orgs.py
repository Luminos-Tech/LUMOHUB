"""Phase 3.2 tests: B2B /api/v2/orgs/* tenant isolation + iOS Critical Alerts APNs payloads."""
from __future__ import annotations

import asyncio
import base64
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from threading import Barrier
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.security_v2 import hash_password
from app.crud.v2 import device as device_crud
from app.crud.v2.incident import IncidentConflict
from app.crud.v2.organization_ops import claim_org_incident
from app.db.session import get_db
from app.main import app as main_app
from app.models.v2 import SafetyIncident
from app.routes.v2 import _deps, ws_v2
from app.services.v2.push_payloads import IncidentAlert, build_apns_payload, build_expo_payload
from app.services.v2.push_service import MobilePushService

KEY_V = base64.b64encode(bytes(range(1, 33))).decode()
KEY_D = base64.b64encode(bytes(range(101, 133))).decode()
PROXY_TOK = "P" * 10 + "xK92mQr7TnB4wLs5VdY1cHe3GfJ0aUo"


@pytest.fixture
def pg_engine():
    url = os.environ.get("LUMO_V2_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set LUMO_V2_TEST_DATABASE_URL to a migrated PostgreSQL database")
    engine = create_engine(url)
    yield engine
    engine.dispose()


@pytest.fixture
def api_client(pg_engine, tmp_path):
    TestSession = sessionmaker(autocommit=False, autoflush=False, bind=pg_engine)
    _deps.time_limiter._hits.clear()
    _deps.login_fail_limiter._hits.clear()
    _deps.hub_audio_limiter._hits.clear()

    def _override_db():
        db = TestSession()
        try:
            yield db
        finally:
            db.close()

    main_app.dependency_overrides[get_db] = _override_db
    with (
        patch.object(settings, "MASTER_VOICE_ENC_KEY", KEY_V),
        patch.object(settings, "MASTER_DEVICE_SECRET_KEY", KEY_D),
        patch.object(settings, "INTERNAL_PROXY_TOKEN", PROXY_TOK),
        patch.object(settings, "VOICE_STORAGE_DIR", str(tmp_path / "voices")),
        patch.object(settings, "SECRET_KEY", "phase-3.2-test-jwt-secret-32-bytes"),
        patch.object(settings, "ALGORITHM", "HS256"),
        patch.object(ws_v2, "SessionLocal", TestSession),
    ):
        yield TestClient(main_app), TestSession
    main_app.dependency_overrides.pop(get_db, None)


def _register(client: TestClient, name: str, platform: str = "ios") -> tuple[str, dict[str, str]]:
    email = f"org-{uuid.uuid4().hex[:8]}@example.com"
    r = client.post(
        "/api/v2/auth/register",
        json={"email": email, "full_name": name, "password": "Password123!", "platform": platform},
    )
    assert r.status_code == 201
    return email, {"Authorization": f"Bearer {r.json()['access_token']}"}


def _invite_and_join(client: TestClient, org_id: int, admin_hdr: dict[str, str], email: str, user_hdr: dict[str, str], role: str):
    inv = client.post(f"/api/v2/orgs/{org_id}/invites", json={"email": email, "role": role}, headers=admin_hdr)
    assert inv.status_code == 201
    joined = client.post("/api/v2/orgs/join", json={"invite_code": inv.json()["invite_code"]}, headers=user_hdr)
    assert joined.status_code == 200


def test_b2b_org_rbac_isolation_and_incident_triage(api_client):
    client, TestSession = api_client
    _, admin_a_hdr = _register(client, "Admin A")
    staff_a_email, staff_a_hdr = _register(client, "Y Tá A", "android")
    viewer_a_email, viewer_a_hdr = _register(client, "Viewer A")
    _, admin_b_hdr = _register(client, "Admin B")
    _, family_hdr = _register(client, "Con Gái")

    slug_a = f"an-tam-{uuid.uuid4().hex[:6]}"
    org_a = client.post(
        "/api/v2/orgs",
        json={"name": "Viện An Tâm", "slug": slug_a, "org_type": "nursing_home", "ios_critical_alerts_enabled": True},
        headers=admin_a_hdr,
    )
    assert org_a.status_code == 201 and org_a.json()["my_role"] == "org_admin"
    org_a_id = org_a.json()["id"]
    assert client.post("/api/v2/orgs", json={"name": "Dup", "slug": slug_a}, headers=admin_b_hdr).status_code == 409

    org_b_id = client.post(
        "/api/v2/orgs",
        json={"name": "Viện Bình An", "slug": f"binh-an-{uuid.uuid4().hex[:6]}"},
        headers=admin_b_hdr,
    ).json()["id"]

    # Staff & Viewer management via invite/join + sole org_admin guard
    assert client.post(f"/api/v2/orgs/{org_a_id}/members", json={"email": staff_a_email, "role": "care_staff"}, headers=admin_a_hdr).status_code == 404
    _invite_and_join(client, org_a_id, admin_a_hdr, staff_a_email, staff_a_hdr, "care_staff")
    _invite_and_join(client, org_a_id, admin_a_hdr, viewer_a_email, viewer_a_hdr, "viewer")
    assert client.post(f"/api/v2/orgs/{org_a_id}/members", json={"email": viewer_a_email, "role": "care_staff"}, headers=staff_a_hdr).status_code == 403
    admin_me = client.get("/api/v2/auth/me", headers=admin_a_hdr).json()
    assert client.delete(f"/api/v2/orgs/{org_a_id}/members/{admin_me['id']}", headers=admin_a_hdr).json()["error"]["code"] == "SOLE_ORG_ADMIN"

    # Org room stays invisible to B2C GET /households and private voice endpoints, while allowing Org RBAC overview
    room_resp = client.post(f"/api/v2/orgs/{org_a_id}/households", json={"name": "Phòng 201"}, headers=admin_a_hdr)
    assert room_resp.status_code == 201
    room_id = room_resp.json()["id"]
    assert [h["id"] for h in client.get("/api/v2/households", headers=admin_a_hdr).json()] == []
    assert client.get(f"/api/v2/households/{room_id}/overview", headers=admin_a_hdr).status_code == 200
    assert client.get(f"/api/v2/households/{room_id}/voice-messages", headers=staff_a_hdr).status_code == 403

    # B2C family cannot access Org A, and Admin A cannot attach someone else's household
    fam_hh = client.post("/api/v2/households", json={"name": "Nhà Riêng"}, headers=family_hdr).json()["id"]
    assert client.get(f"/api/v2/orgs/{org_a_id}/dashboard", headers=family_hdr).status_code == 403
    assert client.post(f"/api/v2/orgs/{org_a_id}/households/attach", json={"household_id": fam_hh}, headers=admin_a_hdr).status_code == 403

    # Cross-org isolation: Admin B cannot view Org A or claim Admin A's personal household already attached
    admin_own_hh = client.post("/api/v2/households", json={"name": "Phòng Riêng"}, headers=admin_a_hdr).json()["id"]
    assert client.post(f"/api/v2/orgs/{org_a_id}/households/attach", json={"household_id": admin_own_hh}, headers=admin_a_hdr).status_code == 200
    assert client.get(f"/api/v2/orgs/{org_a_id}/dashboard", headers=admin_b_hdr).status_code == 403

    # Seed Hub + Critical Incident inside room_id and test org incident triage & viewer RBAC
    with TestSession() as db, db.begin():
        hub = device_crud.provision_hub(db, serial_code=f"LH2-{uuid.uuid4().hex[:8].upper()}", secret=os.urandom(32), claim_pin_hash=hash_password("7X9P2M4Q"))
        hub.household_id = room_id
        hub.is_online = True
        hub.last_heartbeat_at = datetime.now(timezone.utc)
        inc = SafetyIncident(household_id=room_id, hub_id=hub.id, incident_type="critical_fall", severity="critical")
        db.add(inc)
        db.flush()
        inc_id = inc.id

    dash = client.get(f"/api/v2/orgs/{org_a_id}/dashboard", headers=staff_a_hdr)
    assert dash.status_code == 200
    assert dash.json()["total_rooms"] == 2 and dash.json()["online_hubs"] == 1 and dash.json()["open_incidents"] == 1
    assert client.get(f"/api/v2/orgs/{org_b_id}/incidents/{inc_id}/claim-check", headers=admin_b_hdr).status_code == 405
    assert client.post(f"/api/v2/orgs/{org_b_id}/incidents/{inc_id}/claim-check", headers=admin_b_hdr).status_code == 404
    assert client.post(f"/api/v2/orgs/{org_a_id}/incidents/{inc_id}/claim-check", headers=viewer_a_hdr).status_code == 403

    staff_id = client.get("/api/v2/auth/me", headers=staff_a_hdr).json()["id"]
    barrier = Barrier(2)

    def _race(uid: int) -> bool:
        try:
            with TestSession.begin() as db:
                barrier.wait(timeout=5)
                claim_org_incident(db, org_a_id, uid, inc_id, datetime.now(timezone.utc))
            return True
        except IncidentConflict:
            return False

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(_race, (admin_me["id"], staff_id))) == [False, True]
    assert client.post(f"/api/v2/orgs/{org_a_id}/incidents/{inc_id}/resolve", json={"status": "resolved"}, headers=staff_a_hdr).json()["status"] == "resolved"
    assert client.delete(f"/api/v2/orgs/{org_a_id}/households/{admin_own_hh}", headers=admin_a_hdr).status_code == 200
    assert client.get(f"/api/v2/households/{admin_own_hh}/overview", headers=admin_a_hdr).status_code == 200


def test_ios_critical_alerts_payload_and_org_staff_dispatch(api_client):
    client, TestSession = api_client
    _, admin_hdr = _register(client, "Org Admin", "ios")
    staff_email, staff_hdr = _register(client, "Staff Nurse", "ios")
    viewer_email, viewer_hdr = _register(client, "Viewer Only", "ios")
    _, fam_hdr = _register(client, "Con Cả", "ios")

    admin_tok = uuid.uuid4().hex + uuid.uuid4().hex
    staff_tok = uuid.uuid4().hex + uuid.uuid4().hex
    viewer_tok = uuid.uuid4().hex + uuid.uuid4().hex
    fam_tok = uuid.uuid4().hex + uuid.uuid4().hex
    for hdr, tok in ((admin_hdr, admin_tok), (staff_hdr, staff_tok), (viewer_hdr, viewer_tok), (fam_hdr, fam_tok)):
        assert client.post("/api/v2/push/register-mobile", json={"platform": "ios", "push_token": tok, "token_provider": "apns"}, headers=hdr).status_code == 200

    # Household WITHOUT entitlement -> time-sensitive + sound="default"
    hh_plain = client.post("/api/v2/households", json={"name": "Nhà Thường"}, headers=fam_hdr).json()["id"]
    with TestSession() as db, db.begin():
        inc_plain = SafetyIncident(household_id=hh_plain, incident_type="critical_fall", severity="critical")
        db.add(inc_plain)
        db.flush()
        inc_plain_id = inc_plain.id
        alert_plain = IncidentAlert.from_incident(db, inc_plain)
    assert build_apns_payload(alert_plain)["aps"]["interruption-level"] == "time-sensitive"
    assert build_apns_payload(alert_plain)["aps"]["sound"] == "default"
    assert build_expo_payload("ExponentPushToken[x]", "ios", alert_plain)["interruptionLevel"] == "time-sensitive"

    # Household WITH explicit B2C Critical Alerts enabled -> critical APNs sound dict
    assert client.patch(f"/api/v2/households/{hh_plain}", json={"ios_critical_alerts_enabled": True}, headers=fam_hdr).json()["ios_critical_alerts_enabled"] is True
    with TestSession() as db:
        alert_b2c_crit = IncidentAlert.from_incident(db, db.get(SafetyIncident, inc_plain_id))
    apns_crit = build_apns_payload(alert_b2c_crit)
    assert apns_crit["aps"]["interruption-level"] == "critical"
    assert apns_crit["aps"]["sound"] == {"critical": 1, "name": "default", "volume": 1.0}

    # Org WITH Critical Alerts enabled -> critical severity gets critical APNs; warning severity stays time-sensitive
    org_id = client.post(
        "/api/v2/orgs",
        json={"name": "Viện Phúc Thọ", "slug": f"phuc-tho-{uuid.uuid4().hex[:6]}", "ios_critical_alerts_enabled": True},
        headers=admin_hdr,
    ).json()["id"]
    _invite_and_join(client, org_id, admin_hdr, staff_email, staff_hdr, "care_staff")
    _invite_and_join(client, org_id, admin_hdr, viewer_email, viewer_hdr, "viewer")
    room_id = client.post(f"/api/v2/orgs/{org_id}/households", json={"name": "Phòng VIP 9"}, headers=admin_hdr).json()["id"]

    with TestSession() as db, db.begin():
        inc_org_crit = SafetyIncident(household_id=room_id, incident_type="sos_button", severity="critical")
        inc_org_warn = SafetyIncident(household_id=room_id, incident_type="soft_fall", severity="warning")
        db.add_all([inc_org_crit, inc_org_warn])
        db.flush()
        alert_org_crit = IncidentAlert.from_incident(db, inc_org_crit)
        alert_org_warn = IncidentAlert.from_incident(db, inc_org_warn)

    assert build_apns_payload(alert_org_warn)["aps"]["interruption-level"] == "time-sensitive"
    assert build_expo_payload("ExponentPushToken[y]", "ios", alert_org_crit)["interruptionLevel"] == "critical"

    dispatched: list[tuple[str, dict]] = []

    async def capture(url: str, _hdrs: dict, payload: dict):
        dispatched.append((url, payload))
        return 200, {}

    report = asyncio.run(MobilePushService(transport=capture).notify_open_incident(TestSession, alert_org_crit))
    assert report.delivered == 2  # org_admin + care_staff ONLY (never viewer, never unrelated family)
    urls = [u for u, _ in dispatched]
    assert any(admin_tok in u for u in urls) and any(staff_tok in u for u in urls)
    assert all(viewer_tok not in u and fam_tok not in u for u in urls)
    for _, payload in dispatched:
        assert payload["aps"]["interruption-level"] == "critical"
        assert payload["aps"]["sound"] == {"critical": 1, "name": "default", "volume": 1.0}
        assert "Phòng VIP 9" not in str(payload) and "Viện Phúc Thọ" not in str(payload)
