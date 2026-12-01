"""Pydantic v2 contracts for B2B organizations, staff RBAC, rooms, and incident triage."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import EmailStr, Field, field_validator, model_validator

from . import Contract, validate_phone_optional
from .household import validate_iana_timezone

OrgType = Literal["nursing_home", "disability_center", "clinic", "insurance_partner"]
OrgRole = Literal["org_admin", "care_staff", "viewer"]


class OrganizationCreate(Contract):
    name: str = Field(min_length=1, max_length=150)
    slug: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$")
    org_type: OrgType = "nursing_home"
    contact_phone: str | None = Field(None, max_length=20)
    address: str | None = Field(None, max_length=255)
    timezone: str = Field("Asia/Ho_Chi_Minh", max_length=50)
    ios_critical_alerts_enabled: bool = False

    @field_validator("timezone")
    @classmethod
    def _check_timezone(cls, value: str) -> str:
        return validate_iana_timezone(value)

    @field_validator("contact_phone")
    @classmethod
    def _check_phone(cls, value: str | None) -> str | None:
        return validate_phone_optional(value)


class OrganizationPatch(Contract):
    name: str | None = Field(None, min_length=1, max_length=150)
    org_type: OrgType | None = None
    contact_phone: str | None = Field(None, max_length=20)
    address: str | None = Field(None, max_length=255)
    timezone: str | None = Field(None, max_length=50)
    ios_critical_alerts_enabled: bool | None = None
    is_active: bool | None = None

    @field_validator("timezone")
    @classmethod
    def _check_timezone(cls, value: str | None) -> str | None:
        return validate_iana_timezone(value) if value is not None else None

    @field_validator("contact_phone")
    @classmethod
    def _check_phone(cls, value: str | None) -> str | None:
        return validate_phone_optional(value)


class OrganizationRead(Contract):
    id: int
    name: str
    slug: str
    org_type: OrgType
    contact_phone: str | None = None
    address: str | None = None
    timezone: str
    ios_critical_alerts_enabled: bool = False
    is_active: bool = True
    my_role: OrgRole | None = None


class OrgMemberAdd(Contract):
    user_id: int | None = Field(None, gt=0)
    email: str | None = Field(None, min_length=3, max_length=255)
    role: OrgRole = "care_staff"

    @model_validator(mode="after")
    def _require_target(self) -> "OrgMemberAdd":
        if self.user_id is None and not (self.email and self.email.strip()):
            raise ValueError("Phải cung cấp user_id hoặc email thành viên.")
        return self


class OrgMemberRead(Contract):
    user_id: int
    email: str
    full_name: str
    role: OrgRole
    joined_at: datetime


class OrgInviteCreate(Contract):
    email: EmailStr
    role: OrgRole = "care_staff"


class OrgInviteRead(Contract):
    id: int
    organization_id: int
    invited_email: str
    role: OrgRole
    invite_code: str
    expires_at: datetime


class OrgJoinRequest(Contract):
    invite_code: str = Field(min_length=4, max_length=64)


class OrgHouseholdCreate(Contract):
    name: str = Field(min_length=1, max_length=120)
    timezone: str = Field("Asia/Ho_Chi_Minh", max_length=50)
    ios_critical_alerts_enabled: bool = False

    @field_validator("timezone")
    @classmethod
    def _check_timezone(cls, value: str) -> str:
        return validate_iana_timezone(value)


class OrgHouseholdAttach(Contract):
    household_id: int = Field(gt=0)


class OrgRoomSummary(Contract):
    household_id: int
    name: str
    timezone: str
    ios_critical_alerts_enabled: bool
    hero_state: str
    hub_serial_code: str | None = None
    hub_is_online: bool = False
    open_incidents_count: int = 0
    last_checkin_at: datetime | None = None


class OrgDashboardRead(Contract):
    organization: OrganizationRead
    total_rooms: int
    online_hubs: int
    open_incidents: int
    checking_incidents: int
    checked_in_today_rooms: int
    rooms: list[OrgRoomSummary]


class OrgIncidentRead(Contract):
    id: int
    household_id: int
    household_name: str
    incident_type: str
    severity: Literal["info", "warning", "critical"]
    status: Literal["open", "checking", "resolved", "false_alarm"]
    occurred_at: datetime
    checking_by_user_id: int | None = None
    checking_by_name: str | None = None
    resolved_at: datetime | None = None
