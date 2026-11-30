from pydantic import BaseModel, ConfigDict

class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)

class ErrorDetail(Contract):
    code: str
    message: str
    request_id: str

class ErrorEnvelope(Contract):
    error: ErrorDetail
