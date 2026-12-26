from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.routes.v2 import mount_v2
from app.tasks.scheduler import start_scheduler, stop_scheduler
from app.db.init_db import init_db
from app.services.v2.redis_state import close_sync_redis
from app.services.v2.ws_manager_v2 import ws_manager_v2


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.v2_strict:
        settings.validate_v2_secrets()
    init_db()
    await ws_manager_v2.start_pubsub()
    start_scheduler()
    yield
    stop_scheduler()
    await ws_manager_v2.stop_pubsub()
    close_sync_redis()


app = FastAPI(
    title="LumoHub API",
    description="LUMO Hub backend API (v2 family & elder safety companion + opt-in legacy v1 endpoints)",
    version=settings.APP_VERSION,
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

mount_v2(app)
if settings.ENABLE_LEGACY_V1 and not settings.v2_strict and not settings.is_production:
    from fastapi import Depends, Query
    from app.routes import api_router
    from app.routes.devices import (
        device_ack_tts_job,
        device_next_tts_job,
        device_stream_tts_audio,
    )
    from app.schemas.device import DeviceTTSAckRequest, DeviceTTSAckResponse, DeviceTTSJob
    from app.websocket.routes import router as ws_router

    app.include_router(api_router)
    app.include_router(ws_router)

    @app.get(
        "/v1/devices/{device_code}/next",
        tags=["ESP32 TTS"],
        response_model=DeviceTTSJob,
        responses={204: {"description": "No queued TTS job"}},
    )
    def compat_device_next_tts_job(device_code: str, db: Session = Depends(get_db)):
        return device_next_tts_job(device_code=device_code, db=db)

    @app.get("/v1/devices/{device_code}/audio/{job_id}", tags=["ESP32 TTS"])
    def compat_device_stream_tts_audio(
        device_code: str,
        job_id: str,
        lease: str = Query(..., min_length=1, max_length=64),
        db: Session = Depends(get_db),
    ):
        return device_stream_tts_audio(device_code=device_code, job_id=job_id, lease=lease, db=db)

    @app.post(
        "/v1/devices/{device_code}/ack",
        tags=["ESP32 TTS"],
        response_model=DeviceTTSAckResponse,
    )
    def compat_device_ack_tts_job(
        device_code: str,
        body: DeviceTTSAckRequest,
        db: Session = Depends(get_db),
    ):
        return device_ack_tts_job(device_code=device_code, body=body, db=db)


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": "LumoHub API",
        "version": settings.APP_VERSION,
    }
