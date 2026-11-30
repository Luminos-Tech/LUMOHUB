"""Add B2B organizations, organization_members, and household org/Critical Alerts links."""

from alembic import op

revision = "0008_organizations_b2b"
down_revision = "0007_family_v2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""CREATE TABLE organizations (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(64) NOT NULL UNIQUE,
    org_type VARCHAR(32) NOT NULL DEFAULT 'nursing_home'
        CHECK (org_type IN ('nursing_home', 'disability_center', 'clinic', 'insurance_partner')),
    contact_phone VARCHAR(20),
    address VARCHAR(255),
    timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    ios_critical_alerts_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)""")
    op.execute("""CREATE TABLE organization_members (
    id BIGSERIAL PRIMARY KEY,
    organization_id BIGINT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(24) NOT NULL CHECK (role IN ('org_admin', 'care_staff', 'viewer')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, user_id)
)""")
    op.execute("""CREATE INDEX idx_org_members_user ON organization_members(user_id)""")
    op.execute("""ALTER TABLE households ADD COLUMN ios_critical_alerts_enabled BOOLEAN NOT NULL DEFAULT FALSE""")
    op.execute("""ALTER TABLE households
    ADD CONSTRAINT fk_households_organization_id
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL""")


def downgrade() -> None:
    op.execute("""ALTER TABLE households DROP CONSTRAINT IF EXISTS fk_households_organization_id""")
    op.execute("""ALTER TABLE households DROP COLUMN IF EXISTS ios_critical_alerts_enabled""")
    op.drop_table("organization_members")
    op.drop_table("organizations")
