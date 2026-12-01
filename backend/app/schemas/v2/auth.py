from typing import Literal
from pydantic import EmailStr, Field, field_validator
from . import Contract, validate_phone_optional

Platform = Literal["web", "ios", "android"]

class Login(Contract):
    email: EmailStr
    password: str = Field(min_length=1, max_length=1024)
    platform: Platform = "web"
    device_name: str | None = Field(None, max_length=100)

class Register(Login):
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=1024)

class Refresh(Contract):
    refresh_token: str | None = Field(None, min_length=1, max_length=2048)

class Tokens(Contract):
    access_token: str
    refresh_token: str | None = None
    token_type: Literal["bearer"] = "bearer"

class WsTicket(Contract):
    ticket: str
    expires_in: Literal[30] = 30

class WsAuth(Contract):
    type: Literal["auth"]
    ticket: str = Field(min_length=1, max_length=512)


class ProfileUpdate(Contract):
    full_name: str = Field(min_length=1, max_length=120)
    phone: str | None = Field(None, max_length=20)

    @field_validator("phone")
    @classmethod
    def _check_phone(cls, value: str | None) -> str | None:
        return validate_phone_optional(value)


class PasswordChange(Contract):
    current_password: str = Field(min_length=1, max_length=1024)
    new_password: str = Field(min_length=8, max_length=1024)
    revoke_other_sessions: bool = True


class PasswordChangeResponse(Contract):
    status: Literal["ok"] = "ok"
    revoked_sessions: int = 0
