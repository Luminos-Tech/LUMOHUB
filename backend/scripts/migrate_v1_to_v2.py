"""Idempotent v1 -> v2 PostgreSQL data migration CLI (users.elderly_* & devices -> v2 tables)."""
from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import string
import sys
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

_ENV_DATABASE_URL = os.environ.get("DATABASE_URL", "")
if not _ENV_DATABASE_URL and not (Path(__file__).resolve().parents[1] / ".env").is_file():
    os.environ["DATABASE_URL"] = "sqlite:///:memory:"

from app.core.config import ConfigError, decode_key32, settings
from app.core.security_v2 import encrypt_device_secret, generate_device_secret, hash_password
from app.crud.v2.session_audit import append_audit
from app.models.device import Device
from app.models.user import User
from app.models.v2 import ElderProfile, Household, HouseholdMember, LumoHub

_PIN_ALPHABET = string.ascii_uppercase + string.digits


def _clean(value: str | None, max_len: int) -> str | None:
    text = (value or "").strip()
    return text[:max_len] if text else None


def _has_v1_legacy_data(user: User, user_devices: list[Device]) -> bool:
    if user_devices:
        return True
    fields = (
        user.elderly_name,
        user.elderly_name_2,
        user.elderly_phone,
        user.elderly_phone_2,
        user.neighbor_name,
        user.neighbor_phone,
        user.address,
    )
    return any(_clean(v, 255) is not None for v in fields)


def _find_or_create_household(db: Session, user: User) -> tuple[Household, bool]:
    hh = db.scalar(
        select(Household)
        .join(HouseholdMember, HouseholdMember.household_id == Household.id)
        .where(HouseholdMember.user_id == user.id, HouseholdMember.role == "owner")
        .order_by(Household.id.asc())
        .limit(1)
    )
    addr = _clean(user.address, 255)
    nb_name = _clean(user.neighbor_name, 150)
    nb_phone = _clean(user.neighbor_phone, 20)
    if hh is not None:
        if hh.address is None and addr is not None:
            hh.address = addr
        if hh.neighbor_name is None and nb_name is not None:
            hh.neighbor_name = nb_name
        if hh.neighbor_phone is None and nb_phone is not None:
            hh.neighbor_phone = nb_phone
        return hh, False

    elder_label = _clean(user.elderly_name, 100) or _clean(user.full_name, 100) or f"Hộ #{user.id}"
    hh_name = elder_label if elder_label.lower().startswith(("nhà", "gia đình")) else f"Nhà {elder_label}"
    hh = Household(
        name=hh_name[:120],
        address=addr,
        neighbor_name=nb_name,
        neighbor_phone=nb_phone,
        timezone="Asia/Ho_Chi_Minh",
    )
    db.add(hh)
    db.flush()
    db.add(HouseholdMember(household_id=hh.id, user_id=user.id, role="owner", relationship_label="Chủ hộ"))
    db.flush()
    return hh, True


def _sync_elders(db: Session, hh_id: int, user: User) -> tuple[int, int]:
    candidates: list[tuple[str, str | None]] = []
    for idx, (raw_name, raw_phone) in enumerate(
        ((user.elderly_name, user.elderly_phone), (user.elderly_name_2, user.elderly_phone_2)),
        start=1,
    ):
        name = _clean(raw_name, 80)
        phone = _clean(raw_phone, 20)
        if name or phone:
            candidates.append((name or f"Người thân {idx}", phone))
    if not candidates:
        return 0, 0

    existing = list(db.scalars(select(ElderProfile).where(ElderProfile.household_id == hh_id)))
    known_by_name = {e.display_name.strip().lower(): e for e in existing}
    known_phones = {e.phone.strip() for e in existing if e.phone and e.phone.strip()}
    created = skipped = 0
    for name, phone in candidates:
        if phone and phone in known_phones:
            skipped += 1
            continue
        prev = known_by_name.get(name.lower())
        if prev is not None:
            if prev.phone is None and phone is not None:
                prev.phone = phone
                known_phones.add(phone)
            skipped += 1
            continue
        row = ElderProfile(household_id=hh_id, display_name=name, phone=phone)
        db.add(row)
        known_by_name[name.lower()] = row
        if phone:
            known_phones.add(phone)
        created += 1
    if created:
        db.flush()
    return created, skipped


def _unique_serial_code(db: Session, legacy_code: str, device_pk: int) -> str:
    slug = re.sub(r"[^A-Za-z0-9]", "X", legacy_code).upper() or f"{device_pk % 10000:04d}"
    base = f"LH2-V1-{slug}"[:32]
    if db.scalar(select(LumoHub.id).where(LumoHub.serial_code == base)) is None:
        return base
    alt = f"LH2-V1-{slug}-{device_pk}"[:32]
    if db.scalar(select(LumoHub.id).where(LumoHub.serial_code == alt)) is None:
        return alt
    return f"LH2-V1-{secrets.token_hex(6).upper()}"[:32]


def _migrate_device(db: Session, dev: Device, hh_id: int, device_key: bytes, now: datetime) -> str:
    legacy_code = (_clean(dev.device_id, 4) or f"{dev.id % 10000:04d}")[:4]
    existing = db.scalar(select(LumoHub).where(LumoHub.legacy_device_code == legacy_code))
    if existing is not None:
        return "conflict" if existing.household_id not in (None, hh_id) else "skipped"

    serial_code = _unique_serial_code(db, legacy_code, dev.id)
    claim_pin = "".join(secrets.choice(_PIN_ALPHABET) for _ in range(8))
    bat = dev.battery_level if dev.battery_level is not None and 0 <= dev.battery_level <= 100 else None
    last_ci = dev.last_checkin_at
    if last_ci is not None and getattr(last_ci, "tzinfo", None) is None:
        last_ci = last_ci.replace(tzinfo=timezone.utc)

    hub = LumoHub(
        household_id=hh_id,
        serial_code=serial_code,
        legacy_device_code=legacy_code,
        device_secret_enc=encrypt_device_secret(generate_device_secret(), serial_code, key=device_key),
        claim_pin_hash=hash_password(claim_pin),
        battery_pct=bat,
        last_checkin_at=last_ci,
        claimed_at=now,
    )
    db.add(hub)
    db.flush()
    return "created"


def migrate_v1_to_v2(db: Session, *, device_key: bytes, dry_run: bool = True) -> dict[str, int | bool]:
    now = datetime.now(timezone.utc)
    users = list(db.scalars(select(User).order_by(User.id.asc())))
    devices_by_user: dict[int, list[Device]] = {}
    for dev in db.scalars(select(Device).order_by(Device.id.asc())):
        devices_by_user.setdefault(dev.user_id, []).append(dev)

    summary: dict[str, int | bool] = {
        "dry_run": dry_run,
        "users_scanned": len(users),
        "users_eligible": 0,
        "households_created": 0,
        "households_skipped": 0,
        "elders_created": 0,
        "elders_skipped": 0,
        "hubs_created": 0,
        "hubs_skipped": 0,
        "hub_conflicts": 0,
    }
    for user in users:
        udevs = devices_by_user.get(user.id, [])
        if not _has_v1_legacy_data(user, udevs):
            continue
        summary["users_eligible"] = int(summary["users_eligible"]) + 1
        hh, hh_created = _find_or_create_household(db, user)
        if hh_created:
            summary["households_created"] = int(summary["households_created"]) + 1
        else:
            summary["households_skipped"] = int(summary["households_skipped"]) + 1

        ec, es = _sync_elders(db, hh.id, user)
        summary["elders_created"] = int(summary["elders_created"]) + ec
        summary["elders_skipped"] = int(summary["elders_skipped"]) + es

        for dev in udevs:
            outcome = _migrate_device(db, dev, hh.id, device_key, now)
            key = {"created": "hubs_created", "skipped": "hubs_skipped", "conflict": "hub_conflicts"}[outcome]
            summary[key] = int(summary[key]) + 1

    changed = (
        int(summary["households_created"]) + int(summary["elders_created"]) + int(summary["hubs_created"])
    ) > 0
    if not dry_run and changed:
        append_audit(db, "V1_TO_V2_DATA_MIGRATED", metadata={k: int(v) for k, v in summary.items() if k != "dry_run"})
    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Idempotent migration of legacy v1 users/devices into LUMO v2 tables.")
    default_db_url = _ENV_DATABASE_URL or (
        "" if settings.DATABASE_URL == "sqlite:///:memory:" else settings.DATABASE_URL
    )
    parser.add_argument("--database-url", default=default_db_url)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true")
    mode.add_argument("--apply", action="store_true")
    args = parser.parse_args(argv)

    if not args.database_url:
        print("Error: --database-url or DATABASE_URL is required.", file=sys.stderr)
        return 2

    dry_run = not bool(args.apply)
    try:
        device_key = decode_key32(
            os.environ.get("MASTER_DEVICE_SECRET_KEY") or settings.MASTER_DEVICE_SECRET_KEY,
            "MASTER_DEVICE_SECRET_KEY",
        )
    except ConfigError as exc:
        print(f"MIGRATE_FAILED: {exc}", file=sys.stderr)
        return 1

    engine = create_engine(args.database_url)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    try:
        with SessionLocal() as db:
            summary = migrate_v1_to_v2(db, device_key=device_key, dry_run=dry_run)
            if dry_run:
                db.rollback()
            else:
                db.commit()
    finally:
        engine.dispose()

    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
