/**
 * @file lumo_band_proto.h
 * @brief Lumo-Band v2 BLE 0x02/0x03 packet codecs, burst trigger, and monotonic step detector.
 */
#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_BAND_PKT_SAMPLE_VER       0x02U
#define LUMO_BAND_PKT_SAMPLE_SIZE      12U
#define LUMO_BAND_PKT_DIAG_VER         0x03U
#define LUMO_BAND_PKT_DIAG_SIZE        20U

#define LUMO_BAND_BURST_PEAK_G         2.5f
#define LUMO_BAND_BURST_FREEFALL_G     0.65f
#define LUMO_BAND_BURST_DURATION_MS    5000LL

typedef struct {
    bool peak_armed;
    uint16_t steps;
    uint64_t last_step_ms;
} lumo_band_step_detector_t;

/* Portable 3-phase fall FSM (free-fall -> impact -> prolonged stillness). Wire states 0..4. */
#define LUMO_BAND_FALL_IMPACT_G        4.0f
#define LUMO_BAND_FALL_STILL_MS        5000U
#define LUMO_BAND_FALL_WINDOW_MS       10000U
#define LUMO_BAND_FALL_MOVE_TO_CLEAR   5U

typedef struct {
    uint8_t state;           /* 0 IDLE,1 MOVE,2 IMPACT_WAIT,3 FALL_CONFIRMED,4 SENSOR_OFFLINE */
    uint64_t impact_ms;
    uint64_t freefall_ms;
    bool freefall_seen;
    uint32_t still_ms;
    uint8_t move_samples;
} lumo_band_fall_fsm_t;

void lumo_band_fall_fsm_init(lumo_band_fall_fsm_t *f);
uint8_t lumo_band_fall_fsm_step(lumo_band_fall_fsm_t *f, bool sensor_online,
                                float accel_g, float gyro_dps, uint64_t now_ms, uint32_t dt_ms);

/* CR2450 coin cell (nRF52840 SAADC) -> percent. Reference curve, not calibrated per cell. */
uint8_t lumo_band_cr2450_mv_to_pct(uint32_t mv);

/* Shared service/characteristic UUIDs (little-endian bytes) for ESP32-C3 and nRF52840. */
extern const uint8_t LUMO_BAND_SVC_UUID128_LE_BYTES[16];
extern const uint8_t LUMO_BAND_CHR_UUID128_LE_BYTES[16];

void lumo_band_step_init(lumo_band_step_detector_t *det);
uint16_t lumo_band_step_update(lumo_band_step_detector_t *det,
                               bool sensor_online,
                               float accel_mag_g,
                               uint64_t now_ms);

bool lumo_band_should_burst(bool sensor_online, uint8_t state, float mag_g, float peak1s_g);

size_t lumo_band_encode_0x02(uint8_t out[LUMO_BAND_PKT_SAMPLE_SIZE],
                             uint8_t state,
                             float mag_g,
                             float peak1s_g,
                             uint8_t hr,
                             uint16_t steps,
                             uint8_t battery);

size_t lumo_band_encode_0x03(uint8_t out[LUMO_BAND_PKT_DIAG_SIZE],
                             uint8_t state,
                             uint16_t seq,
                             uint16_t age_ms,
                             const int16_t accel_raw[3],
                             const int16_t gyro_raw[3],
                             float mag_g);

#ifdef __cplusplus
}
#endif
