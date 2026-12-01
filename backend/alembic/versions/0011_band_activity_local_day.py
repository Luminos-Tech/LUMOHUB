"""Track daily Band activity separately from cumulative device counters."""

import sqlalchemy as sa
from alembic import op

revision = "0011_band_activity_local_day"
down_revision = "0010_security_and_device_hardening"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("lumo_bands", sa.Column("activity_date", sa.Date()))
    op.add_column("lumo_bands", sa.Column("last_raw_activity_minutes", sa.Integer()))
    op.execute("""
        UPDATE lumo_bands AS band
        SET activity_date = (band.last_seen_at AT TIME ZONE household.timezone)::date,
            last_raw_activity_minutes = band.activity_minutes_today
        FROM lumo_hubs AS hub JOIN households AS household ON household.id = hub.household_id
        WHERE hub.id = band.hub_id AND band.last_seen_at IS NOT NULL
    """)


def downgrade() -> None:
    op.drop_column("lumo_bands", "last_raw_activity_minutes")
    op.drop_column("lumo_bands", "activity_date")
