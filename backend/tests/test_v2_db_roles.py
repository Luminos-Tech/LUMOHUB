"""Phase 1.2 unit and negative tests: DB runtime roles, PostgresNonceStore, /audio/ & create_all lock."""
import base64
import importlib.util
import pathlib
import unittest
from unittest.mock import MagicMock, patch

from app.core import db_roles
from app.core.config import ConfigError, Settings

KEY_A = bytes(range(1, 33))
KEY_B = bytes(range(101, 133))
B64_A = base64.b64encode(KEY_A).decode()
B64_B = base64.b64encode(KEY_B).decode()
PROXY = "p" * 8 + "Xk29QmZr7TnB4wLs5VdY1cHe3GfJ0aUo"
HAS_FASTAPI = importlib.util.find_spec("fastapi") is not None


def make_settings(**kw):
    base = dict(
        APP_ENV="test",
        DATABASE_URL="postgresql://lumo_app:x@db/d",
        MIGRATOR_DATABASE_URL="postgresql://lumo_migrator:x@db/d",
        MASTER_VOICE_ENC_KEY=B64_A,
        MASTER_DEVICE_SECRET_KEY=B64_B,
        INTERNAL_PROXY_TOKEN=PROXY,
    )
    base.update(kw)
    return Settings(VAPID_PUBLIC_KEY="a", VAPID_PRIVATE_KEY="b", **base)


class DbRolesTests(unittest.TestCase):
    def sql(self, **kw):
        return db_roles.runtime_grants_sql("lumohub_db", **kw)

    def test_grants_are_dml_only_with_sequence_usage(self):
        sql = self.sql()
        self.assertIn('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public" TO "lumo_app"', sql)
        self.assertIn('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA "public" TO "lumo_app"', sql)
        self.assertIn('NOSUPERUSER NOCREATEDB NOCREATEROLE', sql)
        self.assertIn('REVOKE "lumo_migrator" FROM "lumo_app"', sql)
        for forbidden in ("GRANT ALL", "GRANT CREATE", "TRUNCATE", "REFERENCES", "TRIGGER", "ALTER TABLE", "DROP", "WITH GRANT OPTION"):
            self.assertNotIn(forbidden, sql.upper() if forbidden.isupper() else sql)

    def test_default_privileges_cover_future_migrations(self):
        sql = self.sql()
        self.assertIn('ALTER DEFAULT PRIVILEGES FOR ROLE "lumo_migrator"', sql)
        self.assertEqual(sql.count("ALTER DEFAULT PRIVILEGES"), 3)

    def test_identifier_injection_and_same_role_rejected(self):
        for bad in ('x"; DROP TABLE users;--', "Bad-Name", "", "a" * 64, "with space"):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                db_roles.runtime_grants_sql("db", app_role=bad)
        with self.assertRaises(ValueError):
            db_roles.runtime_grants_sql("db", app_role="same", migrator_role="same")

    def test_verify_runtime_role_passes_only_when_clean(self):
        clean = dict(correct_role=True, privileged=False, database_ddl=False, schema_ddl=False, object_owner=False, function_ddl=False)
        conn = MagicMock()
        conn.execute.return_value.mappings.return_value.one.return_value = clean
        db_roles.verify_runtime_role(conn)
        for flag in ("privileged", "database_ddl", "schema_ddl", "object_owner", "function_ddl"):
            with self.subTest(flag=flag):
                conn.execute.return_value.mappings.return_value.one.return_value = {**clean, flag: True}
                with self.assertRaises(PermissionError):
                    db_roles.verify_runtime_role(conn)
        conn.execute.return_value.mappings.return_value.one.return_value = {**clean, "correct_role": False}
        with self.assertRaises(PermissionError):
            db_roles.verify_runtime_role(conn)

    def test_postgres_nonce_store_is_atomic_under_advisory_lock(self):
        conn = MagicMock()
        conn.execute.return_value.first.side_effect = [None, (1,)]
        engine = MagicMock()
        engine.begin.return_value.__enter__.return_value = conn
        store = db_roles.PostgresNonceStore(engine)
        self.assertTrue(store.claim("A:nonce"))
        self.assertFalse(store.claim("A:nonce"))
        self.assertIn("pg_advisory_xact_lock", str(conn.execute.call_args_list[0].args[0]))
        inserts = [c for c in conn.execute.call_args_list if "INSERT" in str(c.args[0])]
        self.assertEqual(len(inserts), 1)


class LegacyAudioLockTests(unittest.TestCase):
    def test_main_source_has_no_unauthenticated_audio_route(self):
        main = pathlib.Path(__file__).resolve().parents[1] / "app" / "main.py"
        src = main.read_text(encoding="utf-8")
        self.assertNotIn("public_audio_endpoint", src)
        self.assertNotIn('"/audio/"', src)

    @unittest.skipUnless(HAS_FASTAPI, "fastapi not installed in this interpreter")
    def test_root_audio_path_is_not_routed(self):
        from fastapi.testclient import TestClient
        from app.main import app
        client = TestClient(app)
        for method in ("post", "get", "put"):
            kwargs = {"files": {"audio": ("a.wav", b"RIFF", "audio/wav")}} if method == "post" else {}
            res = getattr(client, method)("/audio/", **kwargs)
            self.assertIn(res.status_code, (404, 405))
        self.assertNotIn("/audio/", {getattr(r, "path", "") for r in app.routes})

    @unittest.skipUnless(HAS_FASTAPI, "fastapi not installed in this interpreter")
    def test_init_db_does_not_create_all_by_default(self):
        from app.db import init_db as mod
        non_strict = make_settings(APP_ENV="development", V2_STRICT_SECRETS=False, DEV_CREATE_ALL=False)
        with patch.object(mod, "settings", non_strict), patch("sqlalchemy.MetaData.create_all") as create_all:
            mod.init_db()
        create_all.assert_not_called()

    def test_init_db_refuses_dev_create_all_when_strict(self):
        from app.db import init_db as mod
        strict = make_settings(APP_ENV="production", DEV_CREATE_ALL=True)
        with patch.object(mod, "settings", strict), self.assertRaises(ConfigError):
            mod.init_db()


if __name__ == "__main__":
    unittest.main()
