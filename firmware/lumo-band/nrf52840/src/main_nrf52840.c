/*
 * LUMO Band v2 (nRF52840 / Zephyr): same GATT contract and 0x02/0x03 packets as the ESP32-C3 prototype.
 * Service 12345678-1234-5678-1234-56789abcdef0, characteristic ...def1 (READ | NOTIFY).
 * UNBUILT / UNTESTED on hardware: needs NCS toolchain, board pinout confirmation and bench validation.
 */
#include <math.h>
#include <string.h>

#include <zephyr/kernel.h>
#include <zephyr/bluetooth/bluetooth.h>
#include <zephyr/bluetooth/conn.h>
#include <zephyr/bluetooth/gatt.h>
#include <zephyr/bluetooth/uuid.h>
#include <zephyr/drivers/adc.h>
#include <zephyr/drivers/i2c.h>
#include <zephyr/settings/settings.h>

#include "lumo_band_proto.h"

#define SVC_UUID_VAL  BT_UUID_128_ENCODE(0x12345678, 0x1234, 0x5678, 0x1234, 0x56789abcdef0)
#define CHR_UUID_VAL  BT_UUID_128_ENCODE(0x12345678, 0x1234, 0x5678, 0x1234, 0x56789abcdef1)
#define MPU_ADDR       0x68
#define SAMPLE_MS      100
#define REGULAR_MS     1000
#define FALL_NOTIFY_MS 5000
#define DIAG_IDLE_MS   2000
#define DIAG_BURST_MS  100

static const struct i2c_dt_spec s_mpu = I2C_DT_SPEC_GET(DT_NODELABEL(mpu6050));
static const struct adc_dt_spec s_vdd = ADC_DT_SPEC_GET_BY_IDX(DT_PATH(zephyr_user), 0);

static struct bt_uuid_128 s_svc = BT_UUID_INIT_128(SVC_UUID_VAL);
static struct bt_uuid_128 s_chr = BT_UUID_INIT_128(CHR_UUID_VAL);
static uint8_t s_sample[LUMO_BAND_PKT_SAMPLE_SIZE];
static bool s_notify;
static struct bt_conn *s_conn;
static K_MUTEX_DEFINE(s_ble_lock);

static ssize_t read_sample(struct bt_conn *c, const struct bt_gatt_attr *a, void *buf, uint16_t len, uint16_t off)
{
    uint8_t copy[LUMO_BAND_PKT_SAMPLE_SIZE];
    k_mutex_lock(&s_ble_lock, K_FOREVER);
    memcpy(copy, s_sample, sizeof(copy));
    k_mutex_unlock(&s_ble_lock);
    return bt_gatt_attr_read(c, a, buf, len, off, copy, sizeof(copy));
}

static void ccc_changed(const struct bt_gatt_attr *a, uint16_t value)
{
    ARG_UNUSED(a);
    k_mutex_lock(&s_ble_lock, K_FOREVER);
    s_notify = (value == BT_GATT_CCC_NOTIFY);
    k_mutex_unlock(&s_ble_lock);
}

BT_GATT_SERVICE_DEFINE(lumo_svc,
    BT_GATT_PRIMARY_SERVICE(&s_svc),
    BT_GATT_CHARACTERISTIC(&s_chr.uuid, BT_GATT_CHRC_READ | BT_GATT_CHRC_NOTIFY,
                           BT_GATT_PERM_READ_ENCRYPT, read_sample, NULL, NULL),
    BT_GATT_CCC(ccc_changed, BT_GATT_PERM_READ | BT_GATT_PERM_WRITE_ENCRYPT),
);

static const struct bt_data s_ad[] = {
    BT_DATA_BYTES(BT_DATA_FLAGS, (BT_LE_AD_GENERAL | BT_LE_AD_NO_BREDR)),
    BT_DATA(BT_DATA_UUID128_ALL, LUMO_BAND_SVC_UUID128_LE_BYTES, 16),
};
static const struct bt_data s_sd[] = {
    BT_DATA(BT_DATA_NAME_COMPLETE, CONFIG_BT_DEVICE_NAME, sizeof(CONFIG_BT_DEVICE_NAME) - 1),
};

static void adv_start_work_cb(struct k_work *w)
{
    ARG_UNUSED(w);
    (void)bt_le_adv_start(BT_LE_ADV_CONN, s_ad, ARRAY_SIZE(s_ad), s_sd, ARRAY_SIZE(s_sd));
}
static K_WORK_DEFINE(s_adv_work, adv_start_work_cb);

static void connected(struct bt_conn *c, uint8_t err)
{
    if (err == 0) {
        k_mutex_lock(&s_ble_lock, K_FOREVER);
        if (s_conn) {
            bt_conn_unref(s_conn);
        }
        s_conn = bt_conn_ref(c);
        s_notify = false;
        k_mutex_unlock(&s_ble_lock);
        (void)bt_conn_set_security(c, BT_SECURITY_L2); /* Just-Works SC bonding */
    } else {
        k_work_submit(&s_adv_work);
    }
}

static void disconnected(struct bt_conn *c, uint8_t reason)
{
    ARG_UNUSED(c); ARG_UNUSED(reason);
    k_mutex_lock(&s_ble_lock, K_FOREVER);
    if (s_conn) { bt_conn_unref(s_conn); s_conn = NULL; }
    s_notify = false;
    k_mutex_unlock(&s_ble_lock);
    k_work_submit(&s_adv_work);
}

BT_CONN_CB_DEFINE(conn_cbs) = {.connected = connected, .disconnected = disconnected};

static void mpu_init(void)
{
    if (!device_is_ready(s_mpu.bus)) return;
    const uint8_t who_reg = 0x75;
    uint8_t who_val = 0;
    if (i2c_write_read_dt(&s_mpu, &who_reg, 1, &who_val, 1) != 0 || who_val != MPU_ADDR) return;
    const uint8_t wake_cmd[2] = {0x6B, 0x00}; /* PWR_MGMT_1: wake up internal 8MHz clock */
    const uint8_t gyro_cmd[2] = {0x1B, 0x00}; /* GYRO_CONFIG: +/-250 dps (131 LSB/dps) */
    const uint8_t cfg_cmd[2]  = {0x1C, 0x10}; /* ACCEL_CONFIG: +/-8g (4096 LSB/g) */
    (void)i2c_write_dt(&s_mpu, wake_cmd, sizeof(wake_cmd));
    k_msleep(100);
    (void)i2c_write_dt(&s_mpu, gyro_cmd, sizeof(gyro_cmd));
    (void)i2c_write_dt(&s_mpu, cfg_cmd, sizeof(cfg_cmd));
}

static bool read_mpu(int16_t accel[3], int16_t gyro[3])
{
    uint8_t raw[14];
    const uint8_t reg = 0x3B;
    if (i2c_write_read_dt(&s_mpu, &reg, 1, raw, sizeof(raw)) != 0) return false;
    for (int i = 0; i < 3; i++) {
        accel[i] = (int16_t)((raw[2 * i] << 8) | raw[2 * i + 1]);
        gyro[i] = (int16_t)((raw[8 + 2 * i] << 8) | raw[9 + 2 * i]);
    }
    return true;
}

static uint8_t read_battery_pct(void)
{
    if (!device_is_ready(s_vdd.dev)) return 255U;
    int16_t raw = 0;
    struct adc_sequence seq = {.buffer = &raw, .buffer_size = sizeof(raw)};
    int32_t mv;
    if (adc_sequence_init_dt(&s_vdd, &seq) != 0 || adc_read_dt(&s_vdd, &seq) != 0) return 255U;
    mv = raw;
    if (adc_raw_to_millivolts_dt(&s_vdd, &mv) != 0 || mv < 0) return 255U;
    return lumo_band_cr2450_mv_to_pct((uint32_t)mv);
}

static void notify_packet(const uint8_t *data, size_t len)
{
    k_mutex_lock(&s_ble_lock, K_FOREVER);
    struct bt_conn *conn = (s_conn && s_notify) ? bt_conn_ref(s_conn) : NULL;
    k_mutex_unlock(&s_ble_lock);
    if (!conn) return;
    if (bt_conn_get_security(conn) >= BT_SECURITY_L2 &&
        bt_le_bond_exists(BT_ID_DEFAULT, bt_conn_get_dst(conn))) {
        (void)bt_gatt_notify(conn, &lumo_svc.attrs[1], data, len);
    }
    bt_conn_unref(conn);
}

int main(void)
{
    mpu_init();
    if (device_is_ready(s_vdd.dev)) {
        (void)adc_channel_setup_dt(&s_vdd);
    }
    (void)bt_enable(NULL);
    (void)settings_load();
    (void)bt_le_adv_start(BT_LE_ADV_CONN, s_ad, ARRAY_SIZE(s_ad), s_sd, ARRAY_SIZE(s_sd));

    lumo_band_step_detector_t steps;
    lumo_band_fall_fsm_t fall;
    lumo_band_step_init(&steps);
    lumo_band_fall_fsm_init(&fall);

    int64_t next_regular = 0, last_fall_notify = -FALL_NOTIFY_MS, next_diag = 0, burst_until = 0;
    uint16_t seq = 0;
    bool was_fall_confirmed = false;
    float window[10] = {0};
    int widx = 0;
    uint8_t batt = 255U;
    int64_t next_batt = 0;

    for (;;) {
        const int64_t now = k_uptime_get();
        int16_t a[3] = {0}, g[3] = {0};
        const bool online = read_mpu(a, g);
        float ax = a[0] / 4096.0f, ay = a[1] / 4096.0f, az = a[2] / 4096.0f;
        float mag = sqrtf(ax * ax + ay * ay + az * az);
        float gx = g[0] / 131.0f, gy = g[1] / 131.0f, gz = g[2] / 131.0f;
        float gmag = sqrtf(gx * gx + gy * gy + gz * gz);
        if (!online) {
            memset(window, 0, sizeof(window));
            widx = 0;
        } else {
            window[widx] = mag;
            widx = (widx + 1) % 10;
        }
        float peak = 0.0f;
        for (int i = 0; i < 10; i++) if (window[i] > peak) peak = window[i];

        const uint8_t state = lumo_band_fall_fsm_step(&fall, online, mag, gmag, (uint64_t)now, SAMPLE_MS);
        const uint16_t step_count = lumo_band_step_update(&steps, online, mag, (uint64_t)now);
        const uint16_t age_ms = online ? 0U : 65535U;
        if (now >= next_batt) { batt = read_battery_pct(); next_batt = now + 60000; }
        if (lumo_band_should_burst(online, state, mag, peak)) {
            burst_until = now + LUMO_BAND_BURST_DURATION_MS;
            if (next_diag > now + DIAG_BURST_MS) next_diag = now;
        }
        const bool burst = (now < burst_until) || (state == 2U);

        /* Send 0x03 diagnostic stream before 0x02 telemetry so Hub marks ai_pending first. */
        if (now >= next_diag) {
            uint8_t diag[LUMO_BAND_PKT_DIAG_SIZE];
            (void)lumo_band_encode_0x03(diag, state, seq, age_ms, a, g, mag);
            if (online) seq++;
            notify_packet(diag, sizeof(diag));
            next_diag = now + (burst ? DIAG_BURST_MS : DIAG_IDLE_MS);
        }

        const bool fall_confirmed = (state == 3U);
        bool should_send = !fall_confirmed && (now >= next_regular);
        if (fall_confirmed && (!was_fall_confirmed || (now - last_fall_notify) >= FALL_NOTIFY_MS)) {
            should_send = true;
        }
        if (should_send) {
            uint8_t pkt[LUMO_BAND_PKT_SAMPLE_SIZE];
            (void)lumo_band_encode_0x02(pkt, state, mag, peak, 0U, step_count, batt);
            k_mutex_lock(&s_ble_lock, K_FOREVER);
            memcpy(s_sample, pkt, sizeof(s_sample));
            k_mutex_unlock(&s_ble_lock);
            notify_packet(pkt, sizeof(pkt));
            if (fall_confirmed) last_fall_notify = now;
            next_regular = now + REGULAR_MS;
        }
        was_fall_confirmed = fall_confirmed;
        k_msleep(SAMPLE_MS);
    }
    return 0;
}
