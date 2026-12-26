"""Audit hardening: per-household incident UUID, web push session binding, single hub per household, and nonce digest index."""

import sqlalchemy as sa
from alembic import op

revision = "0014_audit_hardening"
down_revision = "0013_elder_birth_date_and_birthday"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    if is_pg:
        op.execute(
            """
            DO $$
            DECLARE r RECORD;
            BEGIN
                FOR r IN
                    SELECT conname
                    FROM pg_constraint
                    WHERE conrelid = 'safety_incidents'::regclass
                      AND contype = 'u'
                      AND pg_get_constraintdef(oid) ~* '\\(client_event_uuid\\)'
                LOOP
                    EXECUTE format('ALTER TABLE safety_incidents DROP CONSTRAINT IF EXISTS %I', r.conname);
                END LOOP;
                FOR r IN
                    SELECT i.relname AS idxname
                    FROM pg_index ix
                    JOIN pg_class i ON i.oid = ix.indexrelid
                    JOIN pg_class t ON t.oid = ix.indrelid
                    WHERE t.relname = 'safety_incidents'
                      AND ix.indisunique
                      AND ix.indnatts = 1
                      AND EXISTS (
                          SELECT 1 FROM pg_attribute a
                          WHERE a.attrelid = t.oid
                            AND a.attnum = ix.indkey[0]
                            AND a.attname = 'client_event_uuid'
                      )
                LOOP
                    EXECUTE format('DROP INDEX IF EXISTS %I', r.idxname);
                END LOOP;
            END $$;
            """
        )
        op.create_unique_constraint(
            "uq_safety_incidents_household_uuid",
            "safety_incidents",
            ["household_id", "client_event_uuid"],
        )
    else:
        with op.batch_alter_table("safety_incidents") as batch_op:
            batch_op.create_unique_constraint(
                "uq_safety_incidents_household_uuid",
                ["household_id", "client_event_uuid"],
            )

    op.add_column("push_subscriptions", sa.Column("session_family_id", sa.Uuid(), nullable=True))
    op.create_index("ix_push_subs_user_family", "push_subscriptions", ["user_id", "session_family_id"])

    op.create_index(
        "uq_lumo_hubs_one_per_household",
        "lumo_hubs",
        ["household_id"],
        unique=True,
        postgresql_where=sa.text("household_id IS NOT NULL"),
    )

    if is_pg:
        op.execute(
            "CREATE INDEX IF NOT EXISTS idx_audit_hmac_nonce_digest "
            "ON security_audit_logs ((metadata_json->>'digest')) "
            "WHERE event_code = 'hmac_nonce'"
        )


def downgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    if is_pg:
        op.execute("DROP INDEX IF EXISTS idx_audit_hmac_nonce_digest")

    op.drop_index("uq_lumo_hubs_one_per_household", table_name="lumo_hubs")
    op.drop_index("ix_push_subs_user_family", table_name="push_subscriptions")
    op.drop_column("push_subscriptions", "session_family_id")

    if is_pg:
        op.drop_constraint("uq_safety_incidents_household_uuid", "safety_incidents", type_="unique")
        op.create_unique_constraint(
            "safety_incidents_client_event_uuid_key",
            "safety_incidents",
            ["client_event_uuid"],
        )
    else:
        with op.batch_alter_table("safety_incidents") as batch_op:
            batch_op.drop_constraint("uq_safety_incidents_household_uuid", type_="unique")
