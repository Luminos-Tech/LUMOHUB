from datetime import datetime
from typing import Literal
from pydantic import Field, model_validator
from . import Contract

Resolution = Literal["resolved", "false_alarm"]
IncidentStatus = Literal["open", "checking", "resolved", "false_alarm"]
IncidentType = Literal[
    "critical_fall", "soft_fall", "abnormal_silence", "sos_button",
    "hub_offline", "hub_power_lost", "band_battery_low",
]

class IncidentResolve(Contract):
    status: Resolution
    resolution_note: str | None = Field(None, max_length=3000)

class IncidentRead(Contract):
    id: int
    incident_type: IncidentType
    severity: Literal["info", "warning", "critical"]
    status: IncidentStatus
    occurred_at: datetime
    checking_by_user_id: int | None
    resolved_at: datetime | None
    resolution_note: str | None = None

_UUID_RE = r"^(?:[0-9a-fA-F]{32}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$"


class HubEvent(Contract):
    event_uuid: str = Field(min_length=32, max_length=36, pattern=_UUID_RE)
    occurred_at: int = Field(ge=0, le=4_102_444_800)
    uptime_offset_ms: int = Field(0, ge=0, le=31_536_000_000)

class CheckinEvent(HubEvent):
    type: Literal["checkin_event"]
    source: Literal["hub_button", "voice_reply"]

class SafetyEvent(HubEvent):
    type: Literal["safety_event"]
    event: Literal["critical_fall", "soft_fall", "sos_button"]
    band_slot: Literal[1, 2] | None = None
    ai_class: int | None = Field(None, ge=0, le=4)
    ai_confidence_pct: int | None = Field(None, ge=0, le=100)


class BandDiscoveredEvent(Contract):
    type: Literal["band_discovered"]
    ble_mac: str = Field(pattern=r"^(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$")
    suggested_slot: Literal[1, 2] = 1
    rssi_dbm: int = Field(ge=-127, le=20)
    qr_payload: str = Field(pattern=r"^LUMOBAND:(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$")
    device_name: str | None = Field(None, max_length=64)
    event_uuid: str | None = Field(None, min_length=32, max_length=36, pattern=_UUID_RE)
    occurred_at: int | None = Field(None, ge=0, le=4_102_444_800)
    uptime_offset_ms: int | None = Field(None, ge=0, le=31_536_000_000)

    @model_validator(mode="after")
    def validate_qr_matches_mac(self):
        qr_mac = self.qr_payload.split(":", 1)[1].upper()
        if qr_mac != self.ble_mac.upper():
            raise ValueError("qr_payload MAC does not match ble_mac")
        return self

