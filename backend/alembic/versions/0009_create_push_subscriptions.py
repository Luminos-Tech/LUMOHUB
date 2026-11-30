"""Create push_subscriptions table missing from earlier Alembic migrations."""

from alembic import op

revision = "0009_create_push_subscriptions"
down_revision = "0008_organizations_b2b"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """CREATE TABLE IF NOT EXISTS push_subscriptions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint VARCHAR(512) NOT NULL UNIQUE,
    p256dh VARCHAR(256) NOT NULL,
    auth VARCHAR(128) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMP
)"""
    )
    op.execute(
        """CREATE INDEX IF NOT EXISTS ix_push_subscriptions_user_id ON push_subscriptions(user_id)"""
    )
    op.execute(
        """CREATE INDEX IF NOT EXISTS ix_push_subs_user_active ON push_subscriptions(user_id, is_active)"""
    )


def downgrade() -> None:
    op.execute("""DROP INDEX IF EXISTS ix_push_subs_user_active""")
    op.execute("""DROP INDEX IF EXISTS ix_push_subscriptions_user_id""")
    op.execute("""DROP TABLE IF EXISTS push_subscriptions""")
