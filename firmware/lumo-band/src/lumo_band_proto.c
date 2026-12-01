#include "lumo_band_proto.h"

#include <string.h>

#define STEP_ARM_HIGH_G      1.22f
#define STEP_RESET_LOW_G     1.05f
#define STEP_IMPACT_REJECT_G 2.45f
#define STEP_MIN_INTERVAL_MS 350ULL

static uint16_t float_to_x100(float value)
{
    if (value <= 0.0f) return 0U;
    if (value >= 655.35f) return UINT16_MAX;
    return (uint16_t)(value * 100.0f + 0.5f);
}

static void write_u16_le(uint8_t *dst, uint16_t v)
{
    dst[0] = (uint8_t)(v & 0xFFU);
    dst[1] = (uint8_t)((v >> 8) & 0xFFU);
}

void lumo_band_step_init(lumo_band_step_detector_t *det)
{
    if (det == NULL) return;
    memset(det, 0, sizeof(*det));
}

uint16_t lumo_band_step_update(lumo_band_step_detector_t *det,
                               bool sensor_online,
                               float accel_mag_g,
                               uint64_t now_ms)
{
    if (det == NULL) return 0U;
    if (!sensor_online) {
        det->peak_armed = false;
        return det->steps;
    }
    if (accel_mag_g >= STEP_IMPACT_REJECT_G) {
        det->peak_armed = false;
        return det->steps;
    }
    if (!det->peak_armed) {
        if (accel_mag_g >= STEP_ARM_HIGH_G) {
            det->peak_armed = true;
        }
    } else if (accel_mag_g <= STEP_RESET_LOW_G) {
        det->peak_armed = false;
        if (det->last_step_ms == 0ULL ||
            (now_ms >= det->last_step_ms && (now_ms - det->last_step_ms) >= STEP_MIN_INTERVAL_MS)) {
            det->steps = (uint16_t)(det->steps + 1U);
            det->last_step_ms = now_ms;
        }
    }
    return det->steps;
}

bool lumo_band_should_burst(bool sensor_online, uint8_t state, float mag_g, float peak1s_g)
{
    if (!sensor_online) return false;
    return (state == 2U) ||
           (peak1s_g >= LUMO_BAND_BURST_PEAK_G) ||
           (mag_g > 0.0f && mag_g < LUMO_BAND_BURST_FREEFALL_G);
}

size_t lumo_band_encode_0x02(uint8_t out[LUMO_BAND_PKT_SAMPLE_SIZE],
                             uint8_t state,
                             float mag_g,
                             float peak1s_g,
                             uint8_t hr,
                             uint16_t steps,
                             uint8_t battery)
{
    if (out == NULL) return 0U;
    memset(out, 0, LUMO_BAND_PKT_SAMPLE_SIZE);
    out[0] = LUMO_BAND_PKT_SAMPLE_VER;
    out[1] = state;
    write_u16_le(&out[2], float_to_x100(mag_g));
    write_u16_le(&out[4], float_to_x100(peak1s_g));
    out[6] = hr;
    write_u16_le(&out[7], steps);
    out[9] = battery;
    out[10] = 0x00U;
    out[11] = 0x00U;
    return LUMO_BAND_PKT_SAMPLE_SIZE;
}

size_t lumo_band_encode_0x03(uint8_t out[LUMO_BAND_PKT_DIAG_SIZE],
                             uint8_t state,
                             uint16_t seq,
                             uint16_t age_ms,
                             const int16_t accel_raw[3],
                             const int16_t gyro_raw[3],
                             float mag_g)
{
    if (out == NULL) return 0U;
    memset(out, 0, LUMO_BAND_PKT_DIAG_SIZE);
    out[0] = LUMO_BAND_PKT_DIAG_VER;
    out[1] = state;
    write_u16_le(&out[2], seq);
    write_u16_le(&out[4], age_ms);
    for (int i = 0; i < 3; i++) {
        uint16_t a = accel_raw ? (uint16_t)accel_raw[i] : 0U;
        uint16_t g = gyro_raw ? (uint16_t)gyro_raw[i] : 0U;
        write_u16_le(&out[6 + 2 * i], a);
        write_u16_le(&out[12 + 2 * i], g);
    }
    write_u16_le(&out[18], float_to_x100(mag_g));
    return LUMO_BAND_PKT_DIAG_SIZE;
}

const uint8_t LUMO_BAND_SVC_UUID128_LE_BYTES[16] = {
    0xf0, 0xde, 0xbc, 0x9a, 0x78, 0x56, 0x34, 0x12,
    0x78, 0x56, 0x34, 0x12, 0x78, 0x56, 0x34, 0x12,
};
const uint8_t LUMO_BAND_CHR_UUID128_LE_BYTES[16] = {
    0xf1, 0xde, 0xbc, 0x9a, 0x78, 0x56, 0x34, 0x12,
    0x78, 0x56, 0x34, 0x12, 0x78, 0x56, 0x34, 0x12,
};

uint8_t lumo_band_cr2450_mv_to_pct(uint32_t mv)
{
    static const uint16_t k_mv[]  = {2000, 2500, 2700, 2800, 2900, 3000};
    static const uint8_t  k_pct[] = {   0,    5,   30,   60,   85,  100};
    if (mv <= k_mv[0]) return 0;
    if (mv >= k_mv[5]) return 100;
    for (int i = 1; i < 6; i++) {
        if (mv <= k_mv[i]) {
            uint32_t span_mv = (uint32_t)(k_mv[i] - k_mv[i - 1]);
            uint32_t span_pct = (uint32_t)(k_pct[i] - k_pct[i - 1]);
            return (uint8_t)(k_pct[i - 1] + ((mv - k_mv[i - 1]) * span_pct) / span_mv);
        }
    }
    return 100;
}

void lumo_band_fall_fsm_init(lumo_band_fall_fsm_t *f)
{
    if (f) memset(f, 0, sizeof(*f));
}

static bool gyro_still(float g) { return g < 10.0f; }

uint8_t lumo_band_fall_fsm_step(lumo_band_fall_fsm_t *f, bool sensor_online,
                                float accel_g, float gyro_dps, uint64_t now_ms, uint32_t dt_ms)
{
    if (!f) return 4U;
    if (!sensor_online) { f->freefall_seen = false; f->state = 4U; return f->state; }
    const bool moving = accel_g > 1.5f || gyro_dps > 50.0f;
    const bool still = accel_g >= 0.85f && accel_g <= 1.15f && gyro_still(gyro_dps);

    switch (f->state) {
    case 4U:
    case 0U:
    case 1U:
        f->state = moving ? 1U : 0U;
        if (accel_g > 0.0f && accel_g < LUMO_BAND_BURST_FREEFALL_G) {
            f->freefall_ms = now_ms;
            f->freefall_seen = true;
        }
        if (f->freefall_seen && now_ms - f->freefall_ms > 1000U) f->freefall_seen = false;
        if (f->freefall_seen && accel_g >= LUMO_BAND_FALL_IMPACT_G) {
            f->freefall_seen = false;
            f->state = 2U;
            f->impact_ms = now_ms;
            f->still_ms = 0;
            f->move_samples = 0;
        }
        break;
    case 2U:
        if (moving) {
            f->still_ms = 0;
            if (++f->move_samples >= 3U) { f->state = 1U; f->move_samples = 0; }
        } else if (still) {
            f->move_samples = 0;
            f->still_ms += dt_ms;
            if (f->still_ms >= LUMO_BAND_FALL_STILL_MS) { f->state = 3U; f->move_samples = 0; }
        } else {
            f->still_ms = 0; f->move_samples = 0;
        }
        if (f->state == 2U && now_ms - f->impact_ms >= LUMO_BAND_FALL_WINDOW_MS) f->state = 0U;
        break;
    case 3U:
        if (moving) {
            if (++f->move_samples >= LUMO_BAND_FALL_MOVE_TO_CLEAR) { f->state = 0U; f->move_samples = 0; }
        } else {
            f->move_samples = 0;
        }
        break;
    default:
        f->state = 0U;
        break;
    }
    return f->state;
}
