from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from app.core.config import settings

engine_kwargs: dict = {"echo": False, "pool_pre_ping": True}
if make_url(settings.DATABASE_URL).get_backend_name() == "postgresql":
    # Legacy TIMESTAMP columns store UTC without an offset. Keep database
    # defaults and casts in UTC even when the application container uses UTC+7.
    engine_kwargs["connect_args"] = {"options": "-c timezone=UTC"}
    engine_kwargs["pool_size"] = max(1, settings.DB_POOL_SIZE)
    engine_kwargs["max_overflow"] = max(0, settings.DB_MAX_OVERFLOW)
    engine_kwargs["pool_recycle"] = max(60, settings.DB_POOL_RECYCLE_SECONDS)
engine = create_engine(settings.DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
