"""Allow custom household voice slots and specific-date / daily-completed schedules."""

import sqlalchemy as sa
from alembic import op

revision = "0012_custom_voices_and_schedule_dates"
down_revision = "0011_band_activity_local_day"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        DO $$
        DECLARE r RECORD;
        BEGIN
            FOR r IN
                SELECT conname
                FROM pg_constraint
                WHERE conrelid = 'voice_messages'::regclass
                  AND contype = 'c'
                  AND pg_get_constraintdef(oid) ILIKE '%slot_key%'
            LOOP
                EXECUTE format('ALTER TABLE voice_messages DROP CONSTRAINT IF EXISTS %I', r.conname);
            END LOOP;
        END $$;
        """
    )
    op.alter_column("voice_messages", "slot_key", existing_type=sa.String(length=24), type_=sa.String(length=24))
    op.create_check_constraint(
        "ck_voice_messages_slot_v2",
        "voice_messages",
        "slot_key IN ('greeting', 'health', 'checkin', 'medicine') OR slot_key ~ '^custom_[a-z0-9]{4,12}$'",
    )
    op.add_column("care_schedules", sa.Column("scheduled_date", sa.Date(), nullable=True))
    op.add_column("care_schedules", sa.Column("completed_date", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("care_schedules", "completed_date")
    op.drop_column("care_schedules", "scheduled_date")
    op.drop_constraint("ck_voice_messages_slot_v2", "voice_messages", type_="check")
    op.create_check_constraint(
        "voice_messages_slot_key_check",
        "voice_messages",
        "slot_key IN ('greeting', 'health', 'checkin', 'medicine')",
    )
