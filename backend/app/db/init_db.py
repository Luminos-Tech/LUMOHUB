"""Runtime startup DB hook.

v2 schema is owned by Alembic via MIGRATOR_DATABASE_URL. The runtime role has DML
only, so create_all() is unavailable by default; only an explicit non-strict dev
opt-in (DEV_CREATE_ALL=true) still creates legacy v1 tables.
"""
from urllib.parse import urlparse

from app.core.config import settings


def init_db() -> None:
    if settings.v2_strict:
        settings.validate_v2_secrets()
        from app.core.db_roles import verify_runtime_role
        from app.db.session import engine

        if engine.dialect.name == "postgresql":
            role = urlparse(settings.DATABASE_URL).username or "lumo_app"
            with engine.connect() as conn:
                verify_runtime_role(conn, role)
    if settings.DEV_CREATE_ALL and not settings.v2_strict:
        from app.db.session import Base, engine
        from app.models import user, event, reminder, notification, system_log, user_session, admin_action, device, event_button, push_subscription  # noqa: F401
        Base.metadata.create_all(bind=engine)
        print("DEV_CREATE_ALL: legacy v1 tables created (dev only).")
    else:
        print("Schema managed by Alembic; runtime create_all() skipped.")
