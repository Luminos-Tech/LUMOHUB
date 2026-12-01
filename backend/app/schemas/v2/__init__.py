import re
from pydantic import BaseModel, ConfigDict

_PHONE_RE = re.compile(r"^\+?[0-9\s()-]{6,20}$")


def validate_phone_optional(value: str | None) -> str | None:
    if value is None:
        return None
    clean = value.strip()
    if not clean:
        return None
    digits = sum(1 for ch in clean if ch.isdigit())
    if not _PHONE_RE.fullmatch(clean) or digits < 6:
        raise ValueError("Số điện thoại không hợp lệ.")
    return clean


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)

class ErrorDetail(Contract):
    code: str
    message: str
    request_id: str

class ErrorEnvelope(Contract):
    error: ErrorDetail
