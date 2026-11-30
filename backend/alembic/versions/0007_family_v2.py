"""Add the twelve LUMO Family v2 tables."""

from alembic import op

revision = "0007_family_v2"
down_revision = "0006_add_notification_type"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""-- 1. Hộ gia đình (Điểm danh chung, ngưỡng im lặng, giờ ngủ đêm & cửa mở B2B)
CREATE TABLE households (
    id BIGSERIAL PRIMARY KEY,
    organization_id BIGINT NULL, -- Chừa sẵn cho Phase 3 (B2B Viện dưỡng lão = tập hợp các phòng/households)
    name VARCHAR(120) NOT NULL,
    invite_code_hash VARCHAR(64) UNIQUE,
    invite_expires_at TIMESTAMPTZ,
    address VARCHAR(255),
    neighbor_name VARCHAR(150),
    neighbor_phone VARCHAR(20),
    timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    silence_threshold_hours SMALLINT NOT NULL DEFAULT 12 CHECK (silence_threshold_hours BETWEEN 4 AND 24),
    quiet_hours_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    quiet_start_time CHAR(5) NOT NULL DEFAULT '21:30',
    quiet_end_time CHAR(5) NOT NULL DEFAULT '06:00',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)""")
    op.execute("""CREATE INDEX idx_households_org ON households(organization_id) WHERE organization_id IS NOT NULL""")
    op.execute("""-- 2. Thành viên gia đình
CREATE TABLE household_members (
    id BIGSERIAL PRIMARY KEY,
    household_id BIGINT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'member')),
    relationship_label VARCHAR(60),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (household_id, user_id)
)""")
    op.execute("""CREATE INDEX idx_hm_user ON household_members(user_id)""")
    op.execute("""-- 3. Hồ sơ Người cao tuổi / NKT (Bổ sung phone cho nút Gọi khẩn cấp)
CREATE TABLE elder_profiles (
    id BIGSERIAL PRIMARY KEY,
    household_id BIGINT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    display_name VARCHAR(80) NOT NULL,
    phone VARCHAR(20),
    birth_year SMALLINT,
    gender VARCHAR(16) CHECK (gender IN ('male', 'female', 'other')),
    mobility_group VARCHAR(24) NOT NULL DEFAULT 'independent' CHECK (mobility_group IN ('independent', 'rehab', 'assisted')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)""")
    op.execute("""CREATE INDEX idx_elders_household ON elder_profiles(household_id)""")
    op.execute("""-- 4. Trạm LUMO Hub v2 (ESP32-S3, Pin dự phòng 1S2P 18650, Không màn hình)
CREATE TABLE lumo_hubs (
    id BIGSERIAL PRIMARY KEY,
    household_id BIGINT REFERENCES households(id) ON DELETE SET NULL,
    serial_code VARCHAR(32) NOT NULL UNIQUE,
    legacy_device_code VARCHAR(4) UNIQUE,
    device_secret_enc TEXT NOT NULL,
    claim_pin_hash VARCHAR(128) NOT NULL,
    connection_type VARCHAR(16) NOT NULL DEFAULT 'wifi' CHECK (connection_type IN ('wifi', 'lte_4g')),
    firmware_version VARCHAR(64),
    battery_pct SMALLINT CHECK (battery_pct BETWEEN 0 AND 100),
    is_charging_ac BOOLEAN NOT NULL DEFAULT TRUE,
    power_lost_since TIMESTAMPTZ,
    speaker_volume SMALLINT NOT NULL DEFAULT 80 CHECK (speaker_volume BETWEEN 0 AND 100),
    led_brightness SMALLINT NOT NULL DEFAULT 70 CHECK (led_brightness BETWEEN 0 AND 100),
    grace_period_sec SMALLINT NOT NULL DEFAULT 20 CHECK (grace_period_sec BETWEEN 10 AND 30),
    mic_muted_hw BOOLEAN NOT NULL DEFAULT FALSE,
    is_online BOOLEAN NOT NULL DEFAULT FALSE,
    rssi_dbm SMALLINT,
    daily_ai_quota_used SMALLINT NOT NULL DEFAULT 0,
    quota_reset_date DATE NOT NULL DEFAULT CURRENT_DATE,
    last_heartbeat_at TIMESTAMPTZ,
    last_checkin_at TIMESTAMPTZ,
    claimed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)""")
    op.execute("""CREATE INDEX idx_hubs_household ON lumo_hubs(household_id)""")
    op.execute("""CREATE INDEX idx_hubs_online_hb ON lumo_hubs(is_online, last_heartbeat_at)""")
    op.execute("""-- 5. Phụ kiện đeo LUMO Band v2 (Tối đa 2 vòng / Hub, không nút bấm)
CREATE TABLE lumo_bands (
    id BIGSERIAL PRIMARY KEY,
    hub_id BIGINT NOT NULL REFERENCES lumo_hubs(id) ON DELETE CASCADE,
    elder_profile_id BIGINT UNIQUE REFERENCES elder_profiles(id) ON DELETE SET NULL,
    slot_index SMALLINT NOT NULL CHECK (slot_index IN (1, 2)),
    ble_mac VARCHAR(17) NOT NULL UNIQUE,
    wear_mode VARCHAR(24) NOT NULL DEFAULT 'wrist_band' CHECK (wear_mode IN ('wrist_band', 'chest_pendant')),
    battery_pct SMALLINT CHECK (battery_pct BETWEEN 0 AND 100),
    battery_low_alerted BOOLEAN NOT NULL DEFAULT FALSE,
    is_ble_connected BOOLEAN NOT NULL DEFAULT FALSE,
    last_raw_steps INT NOT NULL DEFAULT 0,
    steps_today INT NOT NULL DEFAULT 0,
    activity_minutes_today INT NOT NULL DEFAULT 0,
    last_seen_at TIMESTAMPTZ,
    UNIQUE (hub_id, slot_index)
)""")
    op.execute("""-- 6. Thư viện 4 Lời nhắn Giọng nói (AES-256-GCM at rest, thống nhất PCM 24kHz mono)
CREATE TABLE voice_messages (
    id BIGSERIAL PRIMARY KEY,
    household_id BIGINT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    uploaded_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    slot_key VARCHAR(24) NOT NULL CHECK (slot_key IN ('greeting', 'health', 'checkin', 'medicine')),
    title VARCHAR(100) NOT NULL,
    storage_path TEXT NOT NULL,
    encryption_iv VARCHAR(32) NOT NULL,
    audio_codec VARCHAR(16) NOT NULL DEFAULT 'pcm_24k' CHECK (audio_codec IN ('pcm_24k', 'pcm_16k')),
    duration_ms INT NOT NULL CHECK (duration_ms BETWEEN 500 AND 30000),
    sha256_hash VARCHAR(64) NOT NULL,
    synced_to_hub_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (household_id, slot_key)
)""")
    op.execute("""-- 7. Lịch nhắc Chăm sóc Hằng ngày
CREATE TABLE care_schedules (
    id BIGSERIAL PRIMARY KEY,
    household_id BIGINT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    schedule_type VARCHAR(24) NOT NULL CHECK (schedule_type IN ('morning_greeting', 'medicine', 'checkin_prompt', 'evening_care', 'custom')),
    title VARCHAR(150) NOT NULL,
    time_of_day CHAR(5) NOT NULL,
    days_mask SMALLINT NOT NULL DEFAULT 127 CHECK (days_mask BETWEEN 1 AND 127),
    voice_message_id BIGINT REFERENCES voice_messages(id) ON DELETE SET NULL,
    tts_text VARCHAR(300),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_triggered_at TIMESTAMPTZ
)""")
    op.execute("""CREATE INDEX idx_schedules_active ON care_schedules(is_enabled, time_of_day)""")
    op.execute("""-- 8. Điểm danh chung theo Hộ gia đình (Household Check-in: 1 người bấm là cả nhà yên tâm)
CREATE TABLE daily_checkins (
    id BIGSERIAL PRIMARY KEY,
    household_id BIGINT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    checkin_date DATE NOT NULL,
    first_checkin_at TIMESTAMPTZ NOT NULL,
    last_checkin_at TIMESTAMPTZ NOT NULL,
    checkin_source VARCHAR(24) NOT NULL CHECK (checkin_source IN ('hub_button', 'voice_reply')),
    total_interactions INT NOT NULL DEFAULT 1,
    UNIQUE (household_id, checkin_date)
)""")
    op.execute("""CREATE INDEX idx_checkins_hh_date ON daily_checkins(household_id, checkin_date DESC)""")
    op.execute("""-- 9. Sự cố An toàn & Phối hợp Đa thành viên (Idempotent + Chống spam incident)
CREATE TABLE safety_incidents (
    id BIGSERIAL PRIMARY KEY,
    household_id BIGINT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    hub_id BIGINT REFERENCES lumo_hubs(id) ON DELETE SET NULL,
    band_id BIGINT REFERENCES lumo_bands(id) ON DELETE SET NULL,
    elder_profile_id BIGINT REFERENCES elder_profiles(id) ON DELETE SET NULL,
    client_event_uuid VARCHAR(64) UNIQUE,
    incident_type VARCHAR(32) NOT NULL CHECK (incident_type IN ('critical_fall', 'soft_fall', 'abnormal_silence', 'sos_button', 'hub_offline', 'hub_power_lost', 'band_battery_low')),
    severity VARCHAR(16) NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    ai_class SMALLINT,
    ai_confidence_pct SMALLINT,
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'checking', 'resolved', 'false_alarm')),
    checking_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    checking_at TIMESTAMPTZ,
    resolved_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    resolution_note TEXT,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)""")
    op.execute("""CREATE INDEX idx_incidents_hh_status ON safety_incidents(household_id, status, created_at DESC)""")
    op.execute("""-- Chống APScheduler tạo lặp nhiều sự cố đang mở cùng loại (im lặng, offline, mất điện)
CREATE UNIQUE INDEX uq_active_system_incident
    ON safety_incidents(household_id, incident_type)
    WHERE status IN ('open', 'checking')
      AND incident_type IN ('abnormal_silence', 'hub_offline', 'hub_power_lost')""")
    op.execute("""-- 10. Phiên đăng nhập bảo mật (Hash + Token Family Reuse Detection)
CREATE TABLE user_sessions_v2 (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    family_id UUID NOT NULL,
    platform VARCHAR(16) NOT NULL CHECK (platform IN ('web', 'ios', 'android')),
    device_name VARCHAR(100),
    ip_prefix VARCHAR(45),
    revoked_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)""")
    op.execute("""CREATE INDEX idx_sessions_v2_family ON user_sessions_v2(family_id)""")
    op.execute("""-- 11. Token đẩy thông báo Mobile (FCM / APNs / Expo - Phase 2)
CREATE TABLE mobile_push_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform VARCHAR(16) NOT NULL CHECK (platform IN ('ios', 'android')),
    push_token TEXT NOT NULL UNIQUE,
    token_provider VARCHAR(16) NOT NULL CHECK (token_provider IN ('expo', 'fcm', 'apns')),
    device_name VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)""")
    op.execute("""-- 12. Nhật ký Kiểm toán Bảo mật
CREATE TABLE security_audit_logs (
    id BIGSERIAL PRIMARY KEY,
    household_id BIGINT REFERENCES households(id) ON DELETE SET NULL,
    actor_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    hub_id BIGINT REFERENCES lumo_hubs(id) ON DELETE SET NULL,
    event_code VARCHAR(64) NOT NULL,
    ip_masked VARCHAR(45),
    metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)""")
    op.execute("""CREATE INDEX idx_audit_hh_time ON security_audit_logs(household_id, created_at DESC)""")


def downgrade() -> None:
    op.drop_table("security_audit_logs")
    op.drop_table("mobile_push_tokens")
    op.drop_table("user_sessions_v2")
    op.drop_table("safety_incidents")
    op.drop_table("daily_checkins")
    op.drop_table("care_schedules")
    op.drop_table("voice_messages")
    op.drop_table("lumo_bands")
    op.drop_table("lumo_hubs")
    op.drop_table("elder_profiles")
    op.drop_table("household_members")
    op.drop_table("households")
