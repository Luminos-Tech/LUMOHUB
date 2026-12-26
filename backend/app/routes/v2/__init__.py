"""Router aggregator and fail-fast secret gate for /api/v2 and /ws/* v2."""
from __future__ import annotations

from fastapi import APIRouter, FastAPI

from app.core.config import settings
from app.routes.v2 import (
    account,
    admin_ops,
    auth,
    devices,
    households,
    incidents,
    org_dashboard,
    organizations,
    push,
    schedules_checkins,
    voice_messages,
    ws_v2,
)
from app.routes.v2._deps import register_v2_exception_handlers

v2_api_router = APIRouter(prefix="/api/v2")
v2_api_router.include_router(auth.router)
v2_api_router.include_router(account.router)
v2_api_router.include_router(households.router)
v2_api_router.include_router(organizations.router)
v2_api_router.include_router(org_dashboard.router)
v2_api_router.include_router(devices.router)
v2_api_router.include_router(voice_messages.router)
v2_api_router.include_router(schedules_checkins.router)
v2_api_router.include_router(incidents.router)
v2_api_router.include_router(push.router)
v2_api_router.include_router(admin_ops.router)

ws_v2_router = ws_v2.router


def mount_v2(app: FastAPI, *, force_validate: bool = False) -> None:
    """Validate v2 secrets before exposing /api/v2 when production or force-validated."""
    if force_validate or settings.is_production:
        settings.validate_v2_secrets()
    register_v2_exception_handlers(app)
    app.include_router(v2_api_router)
    app.include_router(ws_v2_router)
