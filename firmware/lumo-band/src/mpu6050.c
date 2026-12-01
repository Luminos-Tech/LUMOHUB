#include "mpu6050.h"

#include <stdbool.h>
#include <math.h>
#include <stddef.h>
#include <stdint.h>

#include "driver/i2c_master.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "lumo_band_proto.h"

#define MPU6050_I2C_PORT I2C_NUM_0
#define MPU6050_SDA_GPIO 3
#define MPU6050_SCL_GPIO 4
#define MPU6050_I2C_ADDRESS 0x68
#define MPU6050_I2C_SPEED_HZ 400000
#define MPU6050_I2C_TIMEOUT_MS 100
#define MPU6050_SAMPLE_PERIOD_MS 100
#define MPU6050_PEAK_WINDOW_SAMPLES 10

#define MOVE_G 1.5f
#define MOVE_DPS 50.0f

#define MPU6050_REG_ACCEL_XOUT_H 0x3B
#define MPU6050_REG_GYRO_CONFIG 0x1B
#define MPU6050_REG_ACCEL_CONFIG 0x1C
#define MPU6050_REG_PWR_MGMT_1 0x6B
#define MPU6050_REG_WHO_AM_I 0x75
#define MPU6050_WHO_AM_I_VALUE 0x68

#define MPU6050_ACCEL_CONFIG_8G 0x10
#define MPU6050_ACCEL_LSB_PER_G 4096.0f
#define MPU6050_GYRO_LSB_PER_DPS 131.0f

static const char *TAG = "mpu6050";
static i2c_master_bus_handle_t s_i2c_bus;
static i2c_master_dev_handle_t s_mpu6050;
volatile fall_state_t g_fall_state = STATE_IDLE;
static portMUX_TYPE s_state_lock = portMUX_INITIALIZER_UNLOCKED;
static float s_magnitude_g;
static float s_peak1s_g;
static bool s_moving;
static bool s_sensor_online;
static int16_t s_accel_raw[3];
static int16_t s_gyro_raw[3];
static uint32_t s_sample_sequence;
static int64_t s_sampled_at_ms;
static uint16_t s_steps;
static lumo_band_step_detector_t s_step_det;
static float s_accel_window[MPU6050_PEAK_WINDOW_SAMPLES];
static uint8_t s_accel_window_index;
static uint8_t s_accel_window_count;
static lumo_band_fall_fsm_t s_fall;

static const char *fall_state_name(fall_state_t state)
{
    switch (state) {
    case STATE_IDLE: return "IDLE";
    case STATE_IMPACT_WAIT: return "IMPACT_WAIT";
    case STATE_FALL_CONFIRMED: return "FALL_CONFIRMED";
    case STATE_RECOVERED: return "RECOVERED";
    case STATE_SENSOR_OFFLINE: return "SENSOR_OFFLINE";
    default: return "UNKNOWN";
    }
}

static float vector_magnitude(float x, float y, float z) { return sqrtf((x * x) + (y * y) + (z * z)); }

static void publish_snapshot(float magnitude_g, float peak1s_g,
                             bool moving, bool sensor_online,
                             uint16_t steps,
                             const int16_t *accel_raw, const int16_t *gyro_raw)
{
    portENTER_CRITICAL(&s_state_lock);
    s_magnitude_g = magnitude_g;
    s_peak1s_g = peak1s_g;
    s_moving = moving;
    s_sensor_online = sensor_online;
    s_steps = steps;
    if (sensor_online && accel_raw != NULL && gyro_raw != NULL) {
        for (int i = 0; i < 3; i++) {
            s_accel_raw[i] = accel_raw[i];
            s_gyro_raw[i] = gyro_raw[i];
        }
        s_sample_sequence++;
        s_sampled_at_ms = esp_timer_get_time() / 1000LL;
    }
    portEXIT_CRITICAL(&s_state_lock);
}

static void mark_sensor_offline(void)
{
    portENTER_CRITICAL(&s_state_lock);
    (void)lumo_band_fall_fsm_step(&s_fall, false, 0, 0, 0, 0);
    g_fall_state = STATE_SENSOR_OFFLINE;
    s_peak1s_g = 0.0f;
    s_accel_window_index = 0;
    s_accel_window_count = 0;
    uint16_t steps_keep = s_steps;
    portEXIT_CRITICAL(&s_state_lock);
    (void)lumo_band_step_update(&s_step_det, false, 0.0f, 0ULL);
    publish_snapshot(0.0f, 0.0f, false, false, steps_keep, NULL, NULL);
}

void mpu6050_get_snapshot(mpu6050_snapshot_t *snapshot)
{
    if (snapshot == NULL) {
        return;
    }

    portENTER_CRITICAL(&s_state_lock);
    snapshot->state = g_fall_state;
    snapshot->magnitude_g = s_magnitude_g;
    snapshot->peak1s_g = s_peak1s_g;
    snapshot->moving = s_moving;
    snapshot->sensor_online = s_sensor_online;
    for (int i = 0; i < 3; i++) {
        snapshot->accel_raw[i] = s_accel_raw[i];
        snapshot->gyro_raw[i] = s_gyro_raw[i];
    }
    snapshot->sample_sequence = s_sample_sequence;
    snapshot->sampled_at_ms = s_sampled_at_ms;
    snapshot->steps = s_steps;
    portEXIT_CRITICAL(&s_state_lock);
}

void __attribute__((weak)) on_fall_critical(void) {}

void force_impact_for_test(void)
{
    portENTER_CRITICAL(&s_state_lock);
    lumo_band_fall_fsm_init(&s_fall);
    s_fall.state = 2U;
    s_fall.impact_ms = (uint64_t)(esp_timer_get_time() / 1000LL);
    g_fall_state = STATE_IMPACT_WAIT;
    portEXIT_CRITICAL(&s_state_lock);
}

static void update_fall_state(float accel_g, float gyro_dps, uint64_t now_ms)
{
    portENTER_CRITICAL(&s_state_lock);
    const bool already_confirmed = g_fall_state == STATE_FALL_CONFIRMED;
    switch (lumo_band_fall_fsm_step(&s_fall, true, accel_g, gyro_dps, now_ms, MPU6050_SAMPLE_PERIOD_MS)) {
    case 2U: g_fall_state = STATE_IMPACT_WAIT; break;
    case 3U: g_fall_state = STATE_FALL_CONFIRMED; break;
    default: g_fall_state = STATE_IDLE; break;
    }
    const bool newly_confirmed = g_fall_state == STATE_FALL_CONFIRMED && !already_confirmed;
    portEXIT_CRITICAL(&s_state_lock);
    if (newly_confirmed) on_fall_critical();
}

static esp_err_t write_register(uint8_t reg, uint8_t value)
{
    const uint8_t data[2] = {reg, value};
    return i2c_master_transmit(s_mpu6050, data, sizeof(data), MPU6050_I2C_TIMEOUT_MS);
}

static esp_err_t read_registers(uint8_t reg, uint8_t *data, size_t data_size)
{
    return i2c_master_transmit_receive(s_mpu6050, &reg, sizeof(reg), data, data_size, MPU6050_I2C_TIMEOUT_MS);
}

static int16_t read_i16_be(const uint8_t *data)
{
    return (int16_t)(((uint16_t)data[0] << 8) | (uint16_t)data[1]);
}

static void scan_mpu_addresses(void)
{
    static const uint8_t addresses[] = {0x68, 0x69};
    for (size_t i = 0; i < sizeof(addresses); ++i) {
        esp_err_t err = i2c_master_probe(s_i2c_bus, addresses[i], MPU6050_I2C_TIMEOUT_MS);
        if (err == ESP_OK) ESP_LOGI(TAG, "I2C scan 0x%02X: ACK", addresses[i]);
        else if (err == ESP_ERR_NOT_FOUND) ESP_LOGI(TAG, "I2C scan 0x%02X: no ACK", addresses[i]);
        else ESP_LOGW(TAG, "I2C scan 0x%02X: %s", addresses[i], esp_err_to_name(err));
    }
}

static void release_i2c(void)
{
    if (s_mpu6050 != NULL) { (void)i2c_master_bus_rm_device(s_mpu6050); s_mpu6050 = NULL; }
    if (s_i2c_bus != NULL) { (void)i2c_del_master_bus(s_i2c_bus); s_i2c_bus = NULL; }
}

static void mpu6050_task(void *param)
{
    TickType_t next_wake = xTaskGetTickCount();
    (void)param;

    while (true) {
        uint8_t raw[14];
        esp_err_t err = read_registers(MPU6050_REG_ACCEL_XOUT_H, raw, sizeof(raw));
        if (err != ESP_OK) {
            vTaskDelay(pdMS_TO_TICKS(10));
            err = read_registers(MPU6050_REG_ACCEL_XOUT_H, raw, sizeof(raw));
        }

        if (err == ESP_OK) {
            int16_t accel_raw[3], gyro_raw[3];
            for (int i = 0; i < 3; ++i) {
                accel_raw[i] = read_i16_be(&raw[i * 2]);
                gyro_raw[i] = read_i16_be(&raw[8 + i * 2]);
            }
            const float ax = (float)accel_raw[0] / MPU6050_ACCEL_LSB_PER_G;
            const float ay = (float)accel_raw[1] / MPU6050_ACCEL_LSB_PER_G;
            const float az = (float)accel_raw[2] / MPU6050_ACCEL_LSB_PER_G;
            const float gx = (float)gyro_raw[0] / MPU6050_GYRO_LSB_PER_DPS;
            const float gy = (float)gyro_raw[1] / MPU6050_GYRO_LSB_PER_DPS;
            const float gz = (float)gyro_raw[2] / MPU6050_GYRO_LSB_PER_DPS;
            const long long timestamp_ms = (long long)(esp_timer_get_time() / 1000LL);
            const float accel_magnitude = vector_magnitude(ax, ay, az);
            const float gyro_magnitude = vector_magnitude(gx, gy, gz);
            const bool moving = accel_magnitude > MOVE_G || gyro_magnitude > MOVE_DPS;
            float peak1s_g = 0.0f;

            portENTER_CRITICAL(&s_state_lock);
            s_accel_window[s_accel_window_index] = accel_magnitude;
            s_accel_window_index = (s_accel_window_index + 1) % MPU6050_PEAK_WINDOW_SAMPLES;
            if (s_accel_window_count < MPU6050_PEAK_WINDOW_SAMPLES) ++s_accel_window_count;
            s_peak1s_g = 0.0f;
            for (uint8_t i = 0; i < s_accel_window_count; ++i) {
                if (s_accel_window[i] > s_peak1s_g) s_peak1s_g = s_accel_window[i];
            }
            peak1s_g = s_peak1s_g;
            portEXIT_CRITICAL(&s_state_lock);

            update_fall_state(accel_magnitude, gyro_magnitude, (uint64_t)timestamp_ms);
            const uint16_t steps = lumo_band_step_update(&s_step_det, true, accel_magnitude, (uint64_t)timestamp_ms);
            publish_snapshot(accel_magnitude, peak1s_g, moving, true, steps, accel_raw, gyro_raw);

            ESP_LOGD(TAG, "MPU a=(%.2f,%.2f,%.2f)g |a|=%.2fg |g|=%.2fdps t=%lld st=%s",
                     (double)ax, (double)ay, (double)az, (double)accel_magnitude,
                     (double)gyro_magnitude, timestamp_ms, fall_state_name(g_fall_state));
        } else {
            mark_sensor_offline();
            ESP_LOGW(TAG, "MPU6050 read failed: %s", esp_err_to_name(err));
        }

        vTaskDelayUntil(&next_wake, pdMS_TO_TICKS(MPU6050_SAMPLE_PERIOD_MS));
    }
}

esp_err_t mpu6050_start(void)
{
    const i2c_master_bus_config_t bus_config = {
        .i2c_port = MPU6050_I2C_PORT,
        .sda_io_num = MPU6050_SDA_GPIO,
        .scl_io_num = MPU6050_SCL_GPIO,
        .clk_source = I2C_CLK_SRC_DEFAULT,
        .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    const i2c_device_config_t device_config = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address = MPU6050_I2C_ADDRESS,
        .scl_speed_hz = MPU6050_I2C_SPEED_HZ,
    };
    uint8_t who_am_i = 0;
    esp_err_t err;

    err = i2c_new_master_bus(&bus_config, &s_i2c_bus);
    if (err != ESP_OK) {
        mark_sensor_offline();
        ESP_LOGE(TAG, "Cannot create I2C bus: %s", esp_err_to_name(err));
        return err;
    }

    err = i2c_master_bus_add_device(s_i2c_bus, &device_config, &s_mpu6050);
    if (err != ESP_OK) {
        mark_sensor_offline();
        ESP_LOGE(TAG, "Cannot add MPU6050: %s", esp_err_to_name(err));
        release_i2c();
        return err;
    }

    /* Wake the sensor and clear all PWR_MGMT_1 control bits. */
    err = write_register(MPU6050_REG_PWR_MGMT_1, 0x00);
    if (err == ESP_OK) {
        vTaskDelay(pdMS_TO_TICKS(100));
        err = read_registers(MPU6050_REG_WHO_AM_I, &who_am_i,
                             sizeof(who_am_i));
    }

    if (err != ESP_OK || who_am_i != MPU6050_WHO_AM_I_VALUE) {
        mark_sensor_offline();
        if (err == ESP_OK) {
            ESP_LOGE(TAG, "MPU6050 not found: WHO_AM_I=0x%02X", who_am_i);
            err = ESP_ERR_NOT_FOUND;
        } else {
            ESP_LOGE(TAG, "MPU6050 not found: %s", esp_err_to_name(err));
        }
        scan_mpu_addresses();
        release_i2c();
        return err;
    }

    err = write_register(MPU6050_REG_GYRO_CONFIG, 0x00);
    if (err == ESP_OK) {
        err = write_register(MPU6050_REG_ACCEL_CONFIG,
                             MPU6050_ACCEL_CONFIG_8G);
    }
    if (err != ESP_OK) {
        mark_sensor_offline();
        ESP_LOGE(TAG, "MPU6050 configuration failed: %s",
                 esp_err_to_name(err));
        release_i2c();
        return err;
    }

    ESP_LOGI(TAG, "MPU6050 ready: WHO_AM_I=0x%02X, SDA=%d, SCL=%d",
             who_am_i, MPU6050_SDA_GPIO, MPU6050_SCL_GPIO);

    lumo_band_step_init(&s_step_det);
    if (xTaskCreate(mpu6050_task, "mpu6050", 4096, NULL, 5, NULL) != pdPASS) {
        mark_sensor_offline();
        ESP_LOGE(TAG, "Cannot create MPU6050 task");
        release_i2c();
        return ESP_ERR_NO_MEM;
    }

    return ESP_OK;
}
