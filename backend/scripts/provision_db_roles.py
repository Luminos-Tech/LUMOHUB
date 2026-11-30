"""Provision PostgreSQL migrator/runtime role separation and verify least privilege."""
from __future__ import annotations

import argparse
import os
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

from sqlalchemy import create_engine, text

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.db_roles import runtime_grants_sql, verify_runtime_role


def _ident(name: str) -> str:
    if not re.fullmatch(r"[a-z_][a-z0-9_]{0,62}", name):
        raise ValueError(f"Invalid PostgreSQL identifier: {name}")
    return f'"{name}"'


def _ensure_roles(
    conn,
    *,
    database: str,
    schema: str,
    app_role: str,
    migrator_role: str,
    app_password: str | None,
    migrator_password: str | None,
    transfer_ownership: bool,
) -> None:
    db_q, sc_q = _ident(database), _ident(schema)
    app_q, mig_q = _ident(app_role), _ident(migrator_role)
    for role, pwd in ((migrator_role, migrator_password), (app_role, app_password)):
        exists = conn.execute(text("SELECT 1 FROM pg_roles WHERE rolname = :r"), {"r": role}).first()
        if not exists:
            if not pwd:
                raise RuntimeError(f"Role {role} does not exist and no password was provided")
            conn.execute(text(f"CREATE ROLE {_ident(role)} WITH LOGIN PASSWORD :pwd"), {"pwd": pwd})
    if transfer_ownership:
        conn.execute(text(f"ALTER SCHEMA {sc_q} OWNER TO {mig_q}"))
        conn.execute(text(f"ALTER DATABASE {db_q} OWNER TO {mig_q}"))
        tables = conn.execute(
            text("SELECT tablename FROM pg_tables WHERE schemaname = :sc"), {"sc": schema}
        ).scalars().all()
        for tbl in tables:
            conn.execute(text(f"ALTER TABLE {sc_q}.{_ident(tbl)} OWNER TO {mig_q}"))
        seqs = conn.execute(
            text("SELECT sequence_name FROM information_schema.sequences WHERE sequence_schema = :sc"),
            {"sc": schema},
        ).scalars().all()
        for seq in seqs:
            conn.execute(text(f"ALTER SEQUENCE {sc_q}.{_ident(seq)} OWNER TO {mig_q}"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Apply and verify LUMO v2 PostgreSQL runtime role grants.")
    parser.add_argument("--admin-url", default=os.environ.get("ADMIN_DATABASE_URL") or os.environ.get("MIGRATOR_DATABASE_URL", ""))
    parser.add_argument("--app-url", default=os.environ.get("DATABASE_URL", ""))
    parser.add_argument("--database", default="")
    parser.add_argument("--schema", default="public")
    parser.add_argument("--app-role", default="lumo_app")
    parser.add_argument("--migrator-role", default="lumo_migrator")
    parser.add_argument("--create-roles", action="store_true")
    parser.add_argument("--app-password", default=os.environ.get("LUMO_APP_PASSWORD"))
    parser.add_argument("--migrator-password", default=os.environ.get("LUMO_MIGRATOR_PASSWORD"))
    parser.add_argument("--transfer-ownership", action="store_true")
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args(argv)

    if not args.app_url:
        print("Error: --app-url (or DATABASE_URL) is required.", file=sys.stderr)
        return 2

    db_name = args.database or urlparse(args.app_url).path.lstrip("/")
    if not db_name:
        print("Error: could not infer database name; pass --database.", file=sys.stderr)
        return 2

    if not args.verify_only:
        if not args.admin_url:
            print("Error: --admin-url (or ADMIN_DATABASE_URL / MIGRATOR_DATABASE_URL) is required.", file=sys.stderr)
            return 2
        admin_engine = create_engine(args.admin_url, isolation_level="AUTOCOMMIT")
        try:
            with admin_engine.connect() as conn:
                if args.create_roles or args.transfer_ownership:
                    _ensure_roles(
                        conn,
                        database=db_name,
                        schema=args.schema,
                        app_role=args.app_role,
                        migrator_role=args.migrator_role,
                        app_password=args.app_password,
                        migrator_password=args.migrator_password,
                        transfer_ownership=args.transfer_ownership,
                    )
                sql_block = runtime_grants_sql(
                    db_name,
                    schema=args.schema,
                    app_role=args.app_role,
                    migrator_role=args.migrator_role,
                )
                for stmt in sql_block.split(";"):
                    cleaned = stmt.strip()
                    if cleaned:
                        conn.execute(text(cleaned))
        finally:
            admin_engine.dispose()

    app_engine = create_engine(args.app_url)
    try:
        with app_engine.connect() as conn:
            verify_runtime_role(conn, role=args.app_role)
    finally:
        app_engine.dispose()

    print(f"OK: runtime role '{args.app_role}' verified on database '{db_name}' (schema '{args.schema}').")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
