"""Phase 3.3 Zero-downtime-safe offline rotation of MASTER_VOICE_ENC_KEY & MASTER_DEVICE_SECRET_KEY."""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Iterable
from uuid import uuid4

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import ConfigError, decode_key32, settings
from app.core.security_v2 import decrypt_device_secret, encrypt_device_secret
from app.crud.v2.session_audit import append_audit
from app.models.v2 import LumoHub, VoiceMessage
from app.services.v2 import voice_crypto


def _validate_rotation_pair(old_key: bytes, new_key: bytes, *, other_active_key: bytes | None = None, label: str) -> None:
    if old_key == new_key:
        raise ValueError(f"{label}: NEW key must differ from OLD key")
    if other_active_key is not None and new_key == other_active_key:
        raise ValueError(f"{label}: NEW key must not equal the other master key (key separation)")


def rotate_device_secrets(
    db: Session,
    old_key: bytes,
    new_key: bytes,
    *,
    dry_run: bool = True,
    hub_ids: Iterable[int] | None = None,
) -> int:
    _validate_rotation_pair(old_key, new_key, label="device")
    stmt = select(LumoHub).order_by(LumoHub.id).with_for_update()
    if hub_ids is not None:
        ids = list(hub_ids)
        if not ids:
            return 0
        stmt = stmt.where(LumoHub.id.in_(ids))
    hubs = list(db.scalars(stmt))
    count = 0
    for hub in hubs:
        raw_secret = decrypt_device_secret(hub.device_secret_enc, hub.serial_code, key=old_key)
        rotated = encrypt_device_secret(raw_secret, hub.serial_code, key=new_key)
        if decrypt_device_secret(rotated, hub.serial_code, key=new_key) != raw_secret:
            raise RuntimeError(f"Round-trip verification failed for hub serial={hub.serial_code}")
        if not dry_run:
            hub.device_secret_enc = rotated
        count += 1
    if not dry_run and count > 0:
        append_audit(db, "MASTER_DEVICE_KEY_ROTATED", metadata={"hubs_rotated": count})
    return count


def rotate_voice_messages(
    db: Session,
    voice_dir: Path,
    old_key: bytes,
    new_key: bytes,
    *,
    dry_run: bool = True,
    voice_ids: Iterable[int] | None = None,
) -> int:
    _validate_rotation_pair(old_key, new_key, label="voice")
    root = voice_dir.resolve()
    stmt = select(VoiceMessage).order_by(VoiceMessage.id).with_for_update()
    if voice_ids is not None:
        ids = list(voice_ids)
        if not ids:
            return 0
        stmt = stmt.where(VoiceMessage.id.in_(ids))
    rows = list(db.scalars(stmt))
    staged_new_paths: list[Path] = []
    old_paths_to_unlink: list[Path] = []
    count = 0
    try:
        for row in rows:
            src_path = Path(row.storage_path).resolve()
            if not src_path.is_relative_to(root) or not src_path.is_file():
                raise FileNotFoundError(f"Missing encrypted voice file for voice_id={row.id}: {src_path}")
            pcm = voice_crypto.decrypt_voice(
                src_path.read_bytes(),
                encryption_iv=row.encryption_iv,
                sha256_hash=row.sha256_hash,
                household_id=row.household_id,
                slot_key=row.slot_key,
                audio_codec=row.audio_codec,
                key=old_key,
            )
            enc = voice_crypto.encrypt_voice(
                pcm, household_id=row.household_id, slot_key=row.slot_key, audio_codec=row.audio_codec, key=new_key
            )
            verified_pcm = voice_crypto.decrypt_voice(
                enc.ciphertext,
                encryption_iv=enc.encryption_iv,
                sha256_hash=enc.sha256_hash,
                household_id=row.household_id,
                slot_key=row.slot_key,
                audio_codec=row.audio_codec,
                key=new_key,
            )
            if verified_pcm != pcm:
                raise RuntimeError(f"Round-trip voice verification failed for voice_id={row.id}")
            if not dry_run:
                dst = (root / f"hh_{row.household_id}" / f"{row.slot_key}_rot_{uuid4().hex[:10]}.enc").resolve()
                if not dst.is_relative_to(root):
                    raise ValueError(f"Invalid destination path: {dst}")
                dst.parent.mkdir(parents=True, exist_ok=True)
                tmp = dst.with_suffix(".tmp")
                tmp.write_bytes(enc.ciphertext)
                tmp.replace(dst)
                staged_new_paths.append(dst)
                old_paths_to_unlink.append(src_path)
                row.storage_path = str(dst)
                row.encryption_iv = enc.encryption_iv
            count += 1
        if not dry_run and count > 0:
            append_audit(db, "MASTER_VOICE_KEY_ROTATED", metadata={"voices_rotated": count})
        return count
    except Exception:
        for p in staged_new_paths:
            if p.exists():
                p.unlink(missing_ok=True)
        raise


def cleanup_old_voice_files(paths: list[Path], voice_dir: Path) -> None:
    root = voice_dir.resolve()
    for p in paths:
        rp = p.resolve()
        if rp.is_relative_to(root) and rp.exists():
            rp.unlink()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Rotate LUMO master AES-256-GCM keys via environment variables.")
    parser.add_argument("--database-url", default=os.environ.get("DATABASE_URL") or settings.DATABASE_URL)
    parser.add_argument("--voice-dir", default=os.environ.get("VOICE_STORAGE_DIR") or settings.VOICE_STORAGE_DIR)
    parser.add_argument("--voice", action="store_true")
    parser.add_argument("--device", action="store_true")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true")
    mode.add_argument("--apply", action="store_true")
    args = parser.parse_args(argv)

    if not args.voice and not args.device:
        print("Error: specify at least one of --voice or --device.", file=sys.stderr)
        return 2
    if not args.database_url:
        print("Error: --database-url or DATABASE_URL is required.", file=sys.stderr)
        return 2

    dry_run = bool(args.dry_run)
    voice_dir = Path(args.voice_dir).resolve()
    engine = create_engine(args.database_url)
    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    summary = {"dry_run": dry_run, "devices_rotated": 0, "voices_rotated": 0}
    old_voice_files: list[Path] = []
    try:
        with SessionLocal() as db:
            if args.device:
                old_d = decode_key32(os.environ.get("OLD_MASTER_DEVICE_SECRET_KEY", ""), "OLD_MASTER_DEVICE_SECRET_KEY")
                new_d = decode_key32(os.environ.get("NEW_MASTER_DEVICE_SECRET_KEY", ""), "NEW_MASTER_DEVICE_SECRET_KEY")
                other_v = None
                if os.environ.get("NEW_MASTER_VOICE_ENC_KEY") or os.environ.get("MASTER_VOICE_ENC_KEY"):
                    other_v = decode_key32(
                        os.environ.get("NEW_MASTER_VOICE_ENC_KEY") or os.environ.get("MASTER_VOICE_ENC_KEY", ""),
                        "MASTER_VOICE_ENC_KEY",
                    )
                _validate_rotation_pair(old_d, new_d, other_active_key=other_v, label="device")
                summary["devices_rotated"] = rotate_device_secrets(db, old_d, new_d, dry_run=dry_run)

            if args.voice:
                old_v = decode_key32(os.environ.get("OLD_MASTER_VOICE_ENC_KEY", ""), "OLD_MASTER_VOICE_ENC_KEY")
                new_v = decode_key32(os.environ.get("NEW_MASTER_VOICE_ENC_KEY", ""), "NEW_MASTER_VOICE_ENC_KEY")
                other_d = None
                if os.environ.get("NEW_MASTER_DEVICE_SECRET_KEY") or os.environ.get("MASTER_DEVICE_SECRET_KEY"):
                    other_d = decode_key32(
                        os.environ.get("NEW_MASTER_DEVICE_SECRET_KEY") or os.environ.get("MASTER_DEVICE_SECRET_KEY", ""),
                        "MASTER_DEVICE_SECRET_KEY",
                    )
                _validate_rotation_pair(old_v, new_v, other_active_key=other_d, label="voice")
                rows_before = [Path(r.storage_path) for r in db.scalars(select(VoiceMessage).order_by(VoiceMessage.id))]
                summary["voices_rotated"] = rotate_voice_messages(db, voice_dir, old_v, new_v, dry_run=dry_run)
                if not dry_run:
                    old_voice_files = rows_before

            if dry_run:
                db.rollback()
            else:
                db.commit()
                if old_voice_files:
                    cleanup_old_voice_files(old_voice_files, voice_dir)
    except (ConfigError, ValueError, FileNotFoundError, RuntimeError) as exc:
        print(f"ROTATE_FAILED: {exc}", file=sys.stderr)
        return 1
    finally:
        engine.dispose()

    print(summary)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
