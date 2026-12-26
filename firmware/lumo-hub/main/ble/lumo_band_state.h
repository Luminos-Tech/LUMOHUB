/**
 * @file lumo_band_state.h
 * @brief Multi-slot (2-Band) shared state, MAC whitelist, and fall signal aggregation.
 */
#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#include "lumo_imu_ai.h"
#ifdef ESP_PLATFORM
#include "freertos/FreeRTOS.h"
#endif

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_BAND_MAX_SLOTS          2U
#define LUMO_BAND_OFFLINE_TIMEOUT_MS 15000U

typedef enum {
    BAND_STATE_IDLE           = 0,
    BAND_STATE_MOVE           = 1,
    BAND_STATE_IMPACT_WAIT    = 2,
    BAND_STATE_FALL_CONFIRMED = 3,
    BAND_STATE_SENSOR_OFFLINE = 4,
} band_state_t;

typedef struct {
    uint8_t slot; /* 1 or 2 */
    uint8_t mac[6];
    lumo_wear_mode_t wear_mode;
    bool active;
} lumo_band_whitelist_entry_t;

typedef struct {
    bool has_diagnostic;
    bool has_sample;
    uint8_t state;
    uint16_t sequence;
    uint16_t sensor_age_ms;
    int16_t accel_raw[3];
    int16_t gyro_raw[3];
    uint16_t magnitude_x100;
    uint16_t peak_x100;
    uint64_t received_at_ms;
    uint64_t diagnostic_at_ms;
} lumo_band_diagnostic_t;

typedef struct {
    uint8_t slot_index; /* 1-based (1 or 2) */
    bool configured;
    bool whitelisted;
    bool ble_connected;
    bool ble_bonded;
    uint8_t mac[6];
    lumo_wear_mode_t wear_mode;

    /* Telemetry from 0x02 packet */
    band_state_t state;
    uint8_t heart_rate;
    uint16_t steps;
    uint16_t prev_steps;
    uint64_t active_ms;
    uint32_t activity_day;
    uint16_t activity_minutes;
    uint8_t battery;
    uint16_t magnitude_x100;
    uint16_t peak_x100;
    uint64_t last_update_ms;
    uint64_t last_move_sample_ms;

    /* TinyML & fall output */
    bool ai_ready;
    bool ai_pending;
    bool ai_suppressed;
    uint8_t ai_class;
    uint8_t ai_confidence_pct;
    uint64_t ai_pending_ms;
    uint64_t ai_evaluated_ms;
    char ai_commentary[188];

    /* Latched fall trigger for Hub FSM */
    bool pending_fall;
    bool pending_fall_is_critical;
    uint8_t pending_fall_class;
    uint8_t pending_fall_conf;
    uint64_t last_fall_trigger_ms;

    lumo_band_diagnostic_t diagnostic;
} lumo_band_slot_t;

extern lumo_band_slot_t g_band_slots[LUMO_BAND_MAX_SLOTS];
#ifdef ESP_PLATFORM
extern portMUX_TYPE g_lumo_band_lock;
#endif
void lumo_band_slots_snapshot(lumo_band_slot_t slots[LUMO_BAND_MAX_SLOTS]);

void lumo_band_slots_init(void);

bool lumo_ble_mac_parse(const char *str, uint8_t out_mac[6]);
void lumo_ble_mac_format(const uint8_t mac[6], char out_str[18]);
void lumo_ble_mac_from_nimble(const uint8_t nimble_val[6], uint8_t out_mac[6]);

/* Apply 0..2 whitelist entries; returns bitmask of slot indices (bit 0/1) whose MAC changed/removed. */
uint8_t band_slots_apply_whitelist(const lumo_band_whitelist_entry_t *entries, size_t count);
int band_slots_find_by_mac(const uint8_t mac[6]);
int band_slots_find_free_slot(void);

void band_slot_set_connected(uint8_t slot_idx, bool connected);
void band_slot_set_bonded(uint8_t slot_idx, bool bonded);
void band_slot_set_activity_day(uint8_t slot_idx, uint32_t yyyymmdd);
void band_slot_update_telemetry(uint8_t slot_idx,
                                uint8_t state,
                                uint8_t heart_rate,
                                uint16_t steps,
                                uint8_t battery,
                                uint16_t magnitude_x100,
                                uint16_t peak_x100,
                                uint64_t now_ms);
void band_slot_update_diagnostic(uint8_t slot_idx,
                                 uint8_t state,
                                 uint16_t seq,
                                 uint16_t age_ms,
                                 const int16_t accel[3],
                                 const int16_t gyro[3],
                                 uint16_t mag_x100,
                                 uint64_t now_ms);
void band_slot_mark_impact_pending(uint8_t slot_idx, uint64_t now_ms);
void band_slot_update_ai(uint8_t slot_idx, const lumo_ai_dual_result_t *res, uint64_t now_ms);

bool band_slot_consume_pending_fall(uint8_t slot_idx,
                                    bool *out_is_critical,
                                    uint8_t *out_ai_class,
                                    uint8_t *out_ai_conf);
void band_slots_clear_all_pending_falls(void);
uint8_t band_slots_configured_count(void);
const char *band_state_str(band_state_t state);

#ifdef __cplusplus
}
#endif
