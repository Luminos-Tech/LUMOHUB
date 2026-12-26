"""Phase 3.3 Backup & verification tool for PostgreSQL and encrypted voice_data volume."""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import tarfile
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(65536):
            h.update(chunk)
    return h.hexdigest()


def _docker_run(cmd: list[str], *, input_bytes: bytes | None = None, text: bool = False) -> subprocess.CompletedProcess:
    proc = subprocess.run(cmd, input=input_bytes, capture_output=True, text=text, check=False)
    if proc.returncode != 0:
        err = proc.stderr if isinstance(proc.stderr, str) else proc.stderr.decode("utf-8", errors="replace")
        raise RuntimeError(f"Command failed ({' '.join(cmd)}): {err.strip()}")
    return proc


def _safe_rel_path(name: str, *, allow_dot: bool = False) -> None:
    clean = name.strip()
    if not clean or "\\" in clean or "\x00" in clean:
        raise ValueError(f"Unsafe backup path: {name!r}")
    if clean.startswith("/") or clean.startswith("~") or (len(clean) >= 2 and clean[1] == ":"):
        raise ValueError(f"Absolute path forbidden in backup: {name!r}")
    parts = PurePosixPath(clean).parts
    if ".." in parts:
        raise ValueError(f"Path traversal forbidden in backup: {name!r}")
    if not allow_dot and clean in {".", "./"}:
        raise ValueError(f"Invalid filename in backup: {name!r}")


def verify_backup_dir(backup_dir: Path, *, pg_container: str | None = None) -> dict:
    root = backup_dir.resolve()
    sums_path = root / "SHA256SUMS.txt"
    if not sums_path.is_file():
        raise FileNotFoundError(f"Missing {sums_path}")
    for line in sums_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        expected_hash, fname = line.split(None, 1)
        rel_name = fname.strip()
        _safe_rel_path(rel_name)
        fpath = (root / rel_name).resolve()
        if not fpath.is_relative_to(root) or not fpath.is_file():
            raise FileNotFoundError(f"Missing backup artifact: {fpath}")
        actual = sha256_file(fpath)
        if actual != expected_hash.lower():
            raise ValueError(f"SHA-256 mismatch for {fname}: expected {expected_hash}, got {actual}")

    tar_path = root / "voice_data.tar.gz"
    enc_count = 0
    with tarfile.open(tar_path, "r:gz") as tf:
        for member in tf.getmembers():
            _safe_rel_path(member.name, allow_dot=True)
            if member.issym() or member.islnk() or member.isdev() or member.isfifo() or member.ischr() or member.isblk():
                raise ValueError(f"Unsafe special/link tar member: {member.name!r}")
            if member.isfile():
                extracted = tf.extractfile(member)
                if extracted is not None:
                    while extracted.read(65536):
                        pass
                if member.name.endswith(".enc"):
                    enc_count += 1

    toc_lines = 0
    if pg_container:
        dump_bytes = (backup_dir / "db.dump").read_bytes()
        proc = _docker_run(["docker", "exec", "-i", pg_container, "pg_restore", "--list"], input_bytes=dump_bytes)
        toc_lines = len([x for x in proc.stdout.decode("utf-8", errors="replace").splitlines() if x and not x.startswith(";")])
        if toc_lines == 0:
            raise ValueError("pg_restore --list returned empty TOC")

    manifest = json.loads((backup_dir / "manifest.json").read_text(encoding="utf-8"))
    return {"verified": True, "enc_count": enc_count, "toc_entries": toc_lines, "manifest": manifest}


def create_backup(
    *,
    out_dir: Path,
    pg_container: str,
    pg_user: str,
    pg_db: str,
    voice_volume: str,
    helper_image: str,
    verify: bool,
) -> Path:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_dir = out_dir.resolve() / f"lumo-pilot-backup-{stamp}"
    backup_dir.mkdir(parents=True, exist_ok=False)

    dump_proc = _docker_run([
        "docker", "exec", pg_container, "pg_dump",
        "-U", pg_user, "-d", pg_db, "-Fc", "--no-owner", "--no-acl",
    ])
    dump_path = backup_dir / "db.dump"
    dump_path.write_bytes(dump_proc.stdout)

    rev_proc = _docker_run([
        "docker", "exec", pg_container, "psql",
        "-U", pg_user, "-d", pg_db, "-At", "-c", "SELECT version_num FROM alembic_version LIMIT 1",
    ], text=True)
    alembic_rev = rev_proc.stdout.strip() or "unknown"

    _docker_run(["docker", "volume", "inspect", voice_volume])
    tar_proc = _docker_run([
        "docker", "run", "--rm", "-v", f"{voice_volume}:/src:ro", helper_image,
        "tar", "-czf", "-", "-C", "/src", ".",
    ])
    tar_path = backup_dir / "voice_data.tar.gz"
    tar_path.write_bytes(tar_proc.stdout)

    enc_files: list[str] = []
    with tarfile.open(tar_path, "r:gz") as tf:
        for member in tf.getmembers():
            if member.isfile() and member.name.endswith(".enc"):
                enc_files.append(PurePosixPath(member.name).as_posix().lstrip("/"))

    manifest = {
        "created_at_utc": stamp,
        "pg_database": pg_db,
        "alembic_revision": alembic_rev,
        "voice_volume": voice_volume,
        "voice_enc_count": len(enc_files),
        "voice_enc_files": sorted(enc_files),
        "db_dump_bytes": dump_path.stat().st_size,
        "voice_tar_bytes": tar_path.stat().st_size,
        "excludes_master_keys": ["MASTER_VOICE_ENC_KEY", "MASTER_DEVICE_SECRET_KEY", "SECRET_KEY"],
    }
    manifest_path = backup_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    sums = [
        f"{sha256_file(dump_path)}  db.dump",
        f"{sha256_file(tar_path)}  voice_data.tar.gz",
        f"{sha256_file(manifest_path)}  manifest.json",
    ]
    (backup_dir / "SHA256SUMS.txt").write_text("\n".join(sums) + "\n", encoding="utf-8")

    if verify:
        verify_backup_dir(backup_dir, pg_container=pg_container)
    return backup_dir


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Backup PostgreSQL and encrypted voice_data volume for LUMO Pilot.")
    parser.add_argument("--out-dir", default="backups")
    parser.add_argument("--pg-container", default="lumohub_db_prod")
    parser.add_argument("--pg-user", default="lumohub")
    parser.add_argument("--pg-db", default="lumohub_db")
    parser.add_argument("--voice-volume", default="voice_data_prod")
    parser.add_argument("--helper-image", default="postgres:16-alpine")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args(argv)

    backup_dir = create_backup(
        out_dir=Path(args.out_dir),
        pg_container=args.pg_container,
        pg_user=args.pg_user,
        pg_db=args.pg_db,
        voice_volume=args.voice_volume,
        helper_image=args.helper_image,
        verify=args.verify,
    )
    print(json.dumps({"status": "ok", "backup_dir": str(backup_dir), "verified": bool(args.verify)}))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"BACKUP_FAILED: {exc}", file=sys.stderr)
        raise SystemExit(1)
