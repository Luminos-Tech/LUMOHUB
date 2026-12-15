from datetime import date, datetime
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from pydantic import Field, field_validator
from . import Contract, validate_phone_optional

Role = Literal["owner", "member"]


def validate_birth_date_optional(value: date | None) -> date | None:
    if value is None:
        return None
    if value < date(1900, 1, 1) or value > date.today():
        raise ValueError("Ngày sinh không hợp lệ.")
    return value


def validate_iana_timezone(value: str) -> str:
    clean = value.strip()
    try:
        ZoneInfo(clean)
    except ZoneInfoNotFoundError as exc:
        raise ValueError("Múi giờ không hợp lệ (ví dụ: Asia/Ho_Chi_Minh).") from exc
    return clean


class HouseholdCreate(Contract):
    name: str = Field(min_length=1, max_length=120)
    timezone: str = Field("Asia/Ho_Chi_Minh", max_length=50)

    @field_validator("timezone")
    @classmethod
    def _check_timezone(cls, value: str) -> str:
        return validate_iana_timezone(value)


class HouseholdRead(HouseholdCreate):
    id: int
    address: str | None = None
    quiet_hours_enabled: bool = True
    quiet_start_time: str = "21:30"
    quiet_end_time: str = "06:00"
    silence_threshold_hours: int = 12
    neighbor_name: str | None = None
    neighbor_phone: str | None = None
    ios_critical_alerts_enabled: bool = False


class ElderCreate(Contract):
    display_name: str = Field(min_length=1, max_length=80)
    phone: str | None = Field(None, max_length=20)
    birth_date: date | None = None
    gender: Literal["male", "female", "other"] | None = None
    mobility_group: Literal["independent", "rehab", "assisted"] = "independent"

    @field_validator("phone")
    @classmethod
    def _check_phone(cls, value: str | None) -> str | None:
        return validate_phone_optional(value)

    @field_validator("birth_date")
    @classmethod
    def _check_birth_date(cls, value: date | None) -> date | None:
        return validate_birth_date_optional(value)


class ElderRead(Contract):
    id: int
    display_name: str = Field(min_length=1, max_length=80)
    phone: str | None = Field(None, max_length=20)
    birth_date: date | None = None
    gender: Literal["male", "female", "other"] | None = None
    mobility_group: Literal["independent", "rehab", "assisted"] = "independent"
