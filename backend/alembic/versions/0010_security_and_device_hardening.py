"""Security hardening: push token session family, Hub capabilities, organization invites."""

from alembic import op

revision = "0010_security_and_device_hardening"
down_revision = "0009_create_push_subscriptions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE mobile_push_tokens ADD COLUMN session_family_id UUID")
    op.execute("CREATE INDEX idx_mobile_push_user_family ON mobile_push_tokens(user_id, session_family_id)")
    op.execute("ALTER TABLE lumo_hubs ADD COLUMN capabilities JSONB NOT NULL DEFAULT '[]'::jsonb")
    op.execute(
        """CREATE TABLE organization_invites (
    id BIGSERIAL PRIMARY KEY,
    organization_id BIGINT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    invited_email VARCHAR(150) NOT NULL,
    role VARCHAR(24) NOT NULL CHECK (role IN ('org_admin', 'care_staff', 'viewer')),
    invite_code_hash VARCHAR(64) NOT NULL UNIQUE,
    invited_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)"""
    )
    op.execute("CREATE INDEX idx_org_invites_org_email ON organization_invites(organization_id, invited_email)")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS idx_org_invites_org_email")
    op.execute("DROP TABLE IF EXISTS organization_invites")
    op.execute("ALTER TABLE lumo_hubs DROP COLUMN IF EXISTS capabilities")
    op.execute("DROP INDEX IF EXISTS idx_mobile_push_user_family")
    op.execute("ALTER TABLE mobile_push_tokens DROP COLUMN IF EXISTS session_family_id")
