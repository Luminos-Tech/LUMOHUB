import os
import secrets
from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.user import User
from app.core.security import get_password_hash


def seed():
    db: Session = SessionLocal()
    try:
        if db.query(User).filter(User.email == "admin@lumohub.com").first():
            print("Seed data already exists. Skipping.")
            return

        admin_pass = os.getenv("SEED_ADMIN_PASSWORD") or secrets.token_urlsafe(12)
        demo_pass = os.getenv("SEED_DEMO_PASSWORD") or secrets.token_urlsafe(12)

        admin = User(
            full_name="Admin LumoHub",
            email="admin@lumohub.com",
            password_hash=get_password_hash(admin_pass),
            role="admin",
            is_active=True,
        )
        demo_user = User(
            full_name="Demo User",
            email="demo@lumohub.com",
            password_hash=get_password_hash(demo_pass),
            role="user",
            is_active=True,
        )
        db.add_all([admin, demo_user])
        db.commit()
        print("Seed data inserted for local development.")
        if not os.getenv("SEED_ADMIN_PASSWORD"):
            print("Generated temporary SEED_ADMIN_PASSWORD / SEED_DEMO_PASSWORD (set env vars to customize).")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
