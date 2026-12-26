"""Pydantic v2 contracts for isolated /api/v2/admin/* endpoints."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import Field, model_validator

from . import Contract


class AdminAuditLogRead(Contract):
    id: int
    event_code: str
    actor_user_id: int | None
    household_id: int | None
    hub_id: int | None
    ip_masked: str | None
    metadata: dict[str, Any]
    created_at: datetime


class AdminOverviewRead(Contract):
    users_total: int
    active_users: int
    households_total: int
    hubs_total: int
    hubs_online: int
    hubs_offline: int
    bands_total: int
    open_incidents: int
    checking_incidents: int
    recent_audit_logs: list[AdminAuditLogRead]


class AdminUserRead(Contract):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    active_sessions: int
    created_at: datetime


class AdminUserPatch(Contract):
    role: Literal["user", "admin"] | None = None
    is_active: bool | None = None

    @model_validator(mode="after")
    def require_at_least_one_field(self):
        if self.role is None and self.is_active is None:
            raise ValueError("Cần truyền ít nhất một trường cần cập nhật.")
        return self


class AdminBandMeta(Contract):
    id: int
    slot_index: int
    ble_mac: str
    is_ble_connected: bool
    battery_pct: int | None


class AdminHubRead(Contract):
    id: int
    serial_code: str
    household_id: int | None
    firmware_version: str | None
    connection_type: str
    rssi_dbm: int | None
    is_online: bool
    last_heartbeat_at: datetime | None
    bands: list[AdminBandMeta]


class AdminHubUnclaimResponse(Contract):
    status: Literal["unclaimed"]
    hub_id: int
    previous_household_id: int


class AdminOtaDispatchRequest(Contract):
    url: str = Field(min_length=12, max_length=512)
    version: str = Field(min_length=5, max_length=64)
    sha256: str = Field(min_length=64, max_length=64)
    signature_b64: str | None = Field(None, min_length=16, max_length=1024)


class AdminOtaDispatchResponse(Contract):
    status: Literal["dispatched"]
    hub_id: int
    version: str
    url: str
    sha256: str
