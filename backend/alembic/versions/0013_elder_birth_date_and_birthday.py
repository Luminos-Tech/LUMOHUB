"""Add elder birth_date, birthday notification year, and birthday schedule type."""

import sqlalchemy as sa
from alembic import op

revision = "0013_elder_birth_date_and_birthday"
down_revision = "0012_custom_voices_and_schedule_dates"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("elder_profiles", sa.Column("birth_date", sa.Date(), nullable=True))
    op.add_column("elder_profiles", sa.Column("last_birthday_notified_year", sa.SmallInteger(), nullable=True))
    op.execute(
        """
        DO $$
        DECLARE r RECORD;
        BEGIN
            FOR r IN
                SELECT conname
                FROM pg_constraint
                WHERE conrelid = 'care_schedules'::regclass
                  AND contype = 'c'
                  AND pg_get_constraintdef(oid) ILIKE '%schedule_type%'
            LOOP
                EXECUTE format('ALTER TABLE care_schedules DROP CONSTRAINT IF EXISTS %I', r.conname);
            END LOOP;
        END $$;
        """
    )
    op.create_check_constraint(
        "ck_care_schedules_schedule_type_v2",
        "care_schedules",
        "schedule_type IN ('morning_greeting', 'medicine', 'checkin_prompt', 'evening_care', 'birthday', 'custom')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_care_schedules_schedule_type_v2", "care_schedules", type_="check")
    op.create_check_constraint(
        "care_schedules_schedule_type_check",
        "care_schedules",
        "schedule_type IN ('morning_greeting', 'medicine', 'checkin_prompt', 'evening_care', 'custom')",
    )
    op.drop_column("elder_profiles", "last_birthday_notified_year")
    op.drop_column("elder_profiles", "birth_date")
