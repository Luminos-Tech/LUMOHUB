import re
from typing import Literal
from pydantic import Field, field_validator, model_validator
from . import Contract

MobilePlatform = Literal["ios", "android"]
PushTokenProvider = Literal["expo", "fcm", "apns"]
_APNS_HEX_RE = re.compile(r"^[0-9a-fA-F]{64,200}$")
_BAD_TOKEN_CHARS_RE = re.compile(r"[\s/?#\\]")


def _clean_push_token(value: str) -> str:
    clean = value.strip()
    if not clean or _BAD_TOKEN_CHARS_RE.search(clean):
        raise ValueError("Mã push token chứa ký tự không hợp lệ.")
    return clean


class MobileTokenRegister(Contract):
    platform: MobilePlatform
    push_token: str = Field(min_length=1, max_length=1024)
    token_provider: PushTokenProvider
    device_name: str | None = Field(None, max_length=100)

    @field_validator("push_token")
    @classmethod
    def _validate_token_chars(cls, value: str) -> str:
        return _clean_push_token(value)

    @model_validator(mode="after")
    def _validate_apns_hex(self) -> "MobileTokenRegister":
        if self.token_provider == "apns" and not _APNS_HEX_RE.fullmatch(self.push_token):
            raise ValueError("APNs device token phải là chuỗi hex hợp lệ.")
        return self


class MobileTokenDelete(Contract):
    push_token: str = Field(min_length=1, max_length=1024)

    @field_validator("push_token")
    @classmethod
    def _validate_token_chars(cls, value: str) -> str:
        return _clean_push_token(value)


class MobileTokenRead(Contract):
    id: int
    platform: MobilePlatform
    token_provider: PushTokenProvider
    device_name: str | None = None
    is_active: bool
    status: Literal["registered"] = "registered"
