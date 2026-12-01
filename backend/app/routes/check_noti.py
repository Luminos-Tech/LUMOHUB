from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.schemas.check_noti import (
    CheckNotiCreateRequest,
    CheckNotiUpdateRequest,
    CheckNotiResponse,
)
from app.crud.check_noti import (
    upsert_check_noti,
    get_check_noti_by_device,
    get_all_check_noti,
)
from app.crud.device import get_device_by_code, get_devices_by_user
from app.services.deps import get_current_active_user
from app.models.user import User

router = APIRouter(prefix="/check-noti", tags=["CheckNoti"])


def _require_device_access(db: Session, current_user: User, device: int) -> None:
    if current_user.role == "admin":
        return
    if get_device_by_code(db, user_id=current_user.id, device_code=str(device)) is None:
        raise HTTPException(status_code=403, detail="Device access denied")


@router.post("", response_model=CheckNotiResponse, status_code=201)
def create_or_update(
    body: CheckNotiCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    _require_device_access(db, current_user, body.device)
    record = upsert_check_noti(db, device=body.device, state=body.state)
    return CheckNotiResponse.model_validate(record)


@router.patch("/{device}", response_model=CheckNotiResponse)
def update_by_device(
    device: int,
    body: CheckNotiUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    _require_device_access(db, current_user, device)
    record = upsert_check_noti(db, device=device, state=body.state)
    return CheckNotiResponse.model_validate(record)


@router.get("/{device}", response_model=CheckNotiResponse)
def get_by_device(
    device: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    _require_device_access(db, current_user, device)
    record = get_check_noti_by_device(db, device)
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")
    return CheckNotiResponse.model_validate(record)


@router.get("", response_model=list[CheckNotiResponse])
def list_all(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    if current_user.role == "admin":
        records = get_all_check_noti(db, skip, limit)
        return [CheckNotiResponse.model_validate(r) for r in records]
    owned_codes = {
        int(d.device_id)
        for d in get_devices_by_user(db, current_user.id)
        if d.device_id and d.device_id.isdigit()
    }
    records = [r for r in get_all_check_noti(db, skip, limit) if r.device in owned_codes]
    return [CheckNotiResponse.model_validate(r) for r in records]
