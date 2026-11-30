"""Phase 3.3 Verified Restore script for PostgreSQL (with role grants) and voice_data volume."""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

try:
    from scripts.backup_pilot import verify_backup_dir
except ImportError:
    from backup_pilot import verify_backup_dir


def _ident(name: str) -> str:
    if not re.fullmatch(r"[a-z_][a-z0-9_]{0,62}", name):
        raise ValueError(f"Invalid SQL identifier: {name}")
    return f'"{name}"'


def _docker_run(cmd: list[str], *, input_bytes: bytes | None = None) -> subprocess.CompletedProcess:
    proc = subprocess.run(cmd, input=input_bytes, capture_output=True, check=False)
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"Command failed ({' '.join(cmd)}): {err}")
    return proc


def _post_restore_grants_sql(db_name: str, migrator_role: str, app_role: str) -> str:
    db_q, mig_q, app_q = _ident(db_name), _ident(migrator_role), _ident(app_role)
    return "\n".join((
        f"ALTER ROLE {app_q} NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;",
        f"REVOKE {mig_q} FROM {app_q};",
        f"ALTER DATABASE {db_q} OWNER TO {mig_q};",
        f"ALTER SCHEMA public OWNER TO {mig_q};",
        f"REVOKE ALL ON DATABASE {db_q} FROM PUBLIC;",
        f"REVOKE ALL ON DATABASE {db_q} FROM {app_q};",
        f"REVOKE ALL ON SCHEMA public FROM PUBLIC;",
        f"REVOKE ALL ON SCHEMA public FROM {app_q};",
        f"GRANT CONNECT ON DATABASE {db_q} TO {app_q};",
        f"GRANT USAGE ON SCHEMA public TO {app_q};",
        "DO $$ DECLARE r record; BEGIN "
        "FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP "
        f"EXECUTE format('ALTER TABLE public.%I OWNER TO %I', r.tablename, '{migrator_role}'); "
        "END LOOP; "
        "FOR r IN SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = 'public' LOOP "
        f"EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', r.sequence_name, '{migrator_role}'); "
        "END LOOP; END $$;",
        f"REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, {app_q};",
        f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {app_q};",
        f"REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, {app_q};",
        f"GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {app_q};",
        f"ALTER DEFAULT PRIVILEGES FOR ROLE {mig_q} IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;",
        f"ALTER DEFAULT PRIVILEGES FOR ROLE {mig_q} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {app_q};",
        f"ALTER DEFAULT PRIVILEGES FOR ROLE {mig_q} IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO {app_q};",
    ))


def restore_backup(
    *,
    backup_dir: Path,
    pg_container: str,
    pg_user: str,
    pg_db: str,
    migrator_role: str,
    app_role: str,
    voice_volume: str,
    helper_image: str,
) -> dict:
    check = verify_backup_dir(backup_dir, pg_container=pg_container)
    expected_enc = int(check["manifest"].get("voice_enc_count", 0))

    dump_bytes = (backup_dir / "db.dump").read_bytes()
    _docker_run([
        "docker", "exec", "-i", pg_container,
        "pg_restore", "-U", pg_user, "-d", pg_db, "--clean", "--if-exists",
        "--single-transaction", "--exit-on-error", "--no-owner", "--no-privileges",
    ], input_bytes=dump_bytes)

    grants_sql = _post_restore_grants_sql(pg_db, migrator_role, app_role).encode("utf-8")
    _docker_run([
        "docker", "exec", "-i", pg_container,
        "psql", "-v", "ON_ERROR_STOP=1", "-U", pg_user, "-d", pg_db,
    ], input_bytes=grants_sql)

    tar_bytes = (backup_dir / "voice_data.tar.gz").read_bytes()
    _docker_run(["docker", "volume", "inspect", voice_volume])
    _docker_run([
        "docker", "run", "--rm", "-i", "-v", f"{voice_volume}:/dst", helper_image,
        "sh", "-ec", "find /dst -mindepth 1 -delete && tar -xzf - -C /dst",
    ], input_bytes=tar_bytes)

    count_proc = _docker_run([
        "docker", "run", "--rm", "-v", f"{voice_volume}:/dst:ro", helper_image,
        "sh", "-ec", "find /dst -type f -name '*.enc' | wc -l",
    ])
    restored_enc = int(count_proc.stdout.decode("utf-8").strip() or "0")
    if restored_enc != expected_enc:
        raise RuntimeError(f"Restored .enc count mismatch: expected {expected_enc}, got {restored_enc}")

    counts_sql = (
        "SELECT json_build_object("
        "'households',(SELECT count(*) FROM households),"
        "'hubs',(SELECT count(*) FROM lumo_hubs),"
        "'voices',(SELECT count(*) FROM voice_messages),"
        "'orgs',(SELECT count(*) FROM organizations))::text;"
    ).encode("utf-8")
    row_proc = _docker_run([
        "docker", "exec", "-i", pg_container,
        "psql", "-At", "-U", pg_user, "-d", pg_db,
    ], input_bytes=counts_sql)
    counts = json.loads(row_proc.stdout.decode("utf-8").strip())
    return {"status": "restored", "restored_enc_count": restored_enc, "db_counts": counts}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verified Restore for LUMO Pilot PostgreSQL & voice_data.")
    parser.add_argument("--backup-dir", required=True)
    parser.add_argument("--pg-container", default="lumohub_db_prod")
    parser.add_argument("--pg-user", default="lumohub")
    parser.add_argument("--pg-db", default="lumohub_db")
    parser.add_argument("--migrator-role", default="lumo_migrator")
    parser.add_argument("--app-role", default="lumo_app")
    parser.add_argument("--voice-volume", default="voice_data_prod")
    parser.add_argument("--helper-image", default="postgres:16-alpine")
    parser.add_argument("--confirm-restore", action="store_true")
    args = parser.parse_args(argv)

    backup_dir = Path(args.backup_dir).resolve()
    if not args.confirm_restore:
        verify_backup_dir(backup_dir, pg_container=args.pg_container)
        print("Error: --confirm-restore is required to overwrite DB and voice volume (checksums verified OK).", file=sys.stderr)
        return 2

    res = restore_backup(
        backup_dir=backup_dir,
        pg_container=args.pg_container,
        pg_user=args.pg_user,
        pg_db=args.pg_db,
        migrator_role=args.migrator_role,
        app_role=args.app_role,
        voice_volume=args.voice_volume,
        helper_image=args.helper_image,
    )
    print(json.dumps(res, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"RESTORE_FAILED: {exc}", file=sys.stderr)
        raise SystemExit(1)
