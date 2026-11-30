"""Provision using an administrator connection; never run grants at app startup.

DDL rights derive from ownership and role membership, not ALTER/DROP grants.
verify_runtime_role therefore checks both, including inherited roles and PUBLIC.
PostgresNonceStore commits independently so handler rollback cannot revive a nonce.
"""
import hashlib
import re
from sqlalchemy import text


def _identifier(value: str) -> str:
    if not re.fullmatch(r"[a-z_][a-z0-9_]{0,62}", value):
        raise ValueError("Invalid PostgreSQL identifier")
    return '"' + value + '"'


def runtime_grants_sql(database: str, schema: str = "public",
                       app_role: str = "lumo_app", migrator_role: str = "lumo_migrator") -> str:
    """Roles must already exist with separately managed credentials.
    Run as administrator after migration; schema/tables must belong to migrator.
    PUBLIC revocations intentionally apply to every role in this application DB.
    """
    db, sc, app, mig = map(_identifier, (database, schema, app_role, migrator_role))
    if app_role == migrator_role:
        raise ValueError("Runtime and migrator roles must differ")
    return f"""ALTER ROLE {app} NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
REVOKE {mig} FROM {app};
REVOKE ALL ON DATABASE {db} FROM PUBLIC;
REVOKE ALL ON DATABASE {db} FROM {app};
GRANT CONNECT ON DATABASE {db} TO {app};
REVOKE ALL ON SCHEMA {sc} FROM PUBLIC;
REVOKE ALL ON SCHEMA {sc} FROM {app};
GRANT USAGE ON SCHEMA {sc} TO {app};
REVOKE ALL ON ALL TABLES IN SCHEMA {sc} FROM PUBLIC, {app};
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA {sc} TO {app};
REVOKE ALL ON ALL SEQUENCES IN SCHEMA {sc} FROM PUBLIC, {app};
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA {sc} TO {app};
ALTER DEFAULT PRIVILEGES FOR ROLE {mig} IN SCHEMA {sc}
    REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE {mig} IN SCHEMA {sc}
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {app};
ALTER DEFAULT PRIVILEGES FOR ROLE {mig} IN SCHEMA {sc}
    GRANT USAGE, SELECT ON SEQUENCES TO {app};"""


def verify_runtime_role(connection, role: str = "lumo_app") -> None:
    """Raise if role can CREATE anywhere, own/ALTER/DROP objects, or SET ROLE
    to a privileged owner. Connect directly as role; do not use a superuser session.
    Also refuses TEMP permission and SECURITY DEFINER functions accessible to app.
    """
    row = connection.execute(text("""
SELECT current_user = :role AS correct_role,
 EXISTS (SELECT 1 FROM pg_roles r WHERE
   (r.rolname = :role OR pg_has_role(:role, r.oid, 'MEMBER'))
   AND (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls)) AS privileged,
 EXISTS (SELECT 1 FROM pg_database d WHERE d.datname = current_database()
   AND (pg_has_role(:role, d.datdba, 'MEMBER')
        OR has_database_privilege(:role, d.oid, 'CREATE')
        OR has_database_privilege(:role, d.oid, 'TEMP'))) AS database_ddl,
 EXISTS (SELECT 1 FROM pg_namespace n WHERE n.nspname NOT LIKE 'pg_%'
   AND n.nspname <> 'information_schema'
   AND (pg_has_role(:role, n.nspowner, 'MEMBER')
        OR has_schema_privilege(:role, n.oid, 'CREATE'))) AS schema_ddl,
 EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
   AND pg_has_role(:role, c.relowner, 'MEMBER')) AS object_owner,
 EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
   AND (pg_has_role(:role, p.proowner, 'MEMBER') OR
        (p.prosecdef AND has_function_privilege(:role, p.oid, 'EXECUTE')))) AS function_ddl
"""), {"role": role}).mappings().one()
    if not row["correct_role"] or any(row[k] for k in
            ("privileged", "database_ddl", "schema_ddl", "object_owner", "function_ddl")):
        raise PermissionError("Runtime DB role has DDL/ownership/escalation privileges")


class PostgresNonceStore:
    """Persistent atomic NonceStore over 0007 security_audit_logs (no extra DDL).

    engine must use lumo_app. All instances serialize by transaction advisory lock.
    Records commit BEFORE verification returns; failures must propagate fail-closed.
    Retain nonce records at least 120s. Audit cleanup must exclude recent records.
    Expected pilot scale only; replace with dedicated indexed Redis at scale.
    """
    def __init__(self, engine):
        self.engine = engine

    def claim(self, key: str, ttl_seconds: int = 120) -> bool:
        digest = hashlib.sha256(key.encode()).hexdigest()
        lock_id = int.from_bytes(bytes.fromhex(digest)[:8], "big", signed=True)
        with self.engine.begin() as conn:
            conn.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": lock_id})
            exists = conn.execute(text("""SELECT 1 FROM security_audit_logs
WHERE event_code = 'hmac_nonce' AND metadata_json->>'digest' = :digest
AND created_at > clock_timestamp() - (:ttl * interval '1 second') LIMIT 1"""),
                                  {"digest": digest, "ttl": ttl_seconds}).first()
            if exists:
                return False
            conn.execute(text("""INSERT INTO security_audit_logs(event_code, metadata_json, created_at)
VALUES ('hmac_nonce', jsonb_build_object('digest', CAST(:digest AS text)), clock_timestamp())"""),
                         {"digest": digest})
        return True
