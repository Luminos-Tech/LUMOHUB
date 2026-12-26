/**
 * @file lumo_band_state.c
 * @brief Multi-slot (2-Band) shared state, MAC whitelist, and fall signal aggregation.
 */
#include "lumo_band_state.h"

#include <ctype.h>
#include <stdio.h>
#include <string.h>

#ifdef ESP_PLATFORM
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
portMUX_TYPE g_lumo_band_lock = portMUX_INITIALIZER_UNLOCKED;
#define PENDING_LOCK()   portENTER_CRITICAL(&g_lumo_band_lock)
#define PENDING_UNLOCK() portEXIT_CRITICAL(&g_lumo_band_lock)
#else
#define PENDING_LOCK()   do {} while (0)
#define PENDING_UNLOCK() do {} while (0)
#endif

lumo_band_slot_t g_band_slots[LUMO_BAND_MAX_SLOTS];

void lumo_band_slots_snapshot(lumo_band_slot_t slots[LUMO_BAND_MAX_SLOTS])
{
    PENDING_LOCK();
    memcpy(slots, g_band_slots, sizeof(g_band_slots));
    PENDING_UNLOCK();
}

static const char *const s_state_str[] = {
    [BAND_STATE_IDLE]           = "IDLE",
    [BAND_STATE_MOVE]           = "MOVE",
    [BAND_STATE_IMPACT_WAIT]    = "IMPACT_WAIT",
    [BAND_STATE_FALL_CONFIRMED] = "FALL_CONFIRMED",
    [BAND_STATE_SENSOR_OFFLINE] = "SENSOR_OFFLINE",
};

const char *band_state_str(band_state_t state)
{
    if (state <= BAND_STATE_SENSOR_OFFLINE) {
        return s_state_str[state];
    }
    return "UNKNOWN";
}

void lumo_band_slots_init(void)
{
    memset(g_band_slots, 0, sizeof(g_band_slots));
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        g_band_slots[i].slot_index = (uint8_t)(i + 1U);
    }
    lumo_ai_slots_init();
}

static int hex_val(char c)
{
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

bool lumo_ble_mac_parse(const char *str, uint8_t out_mac[6])
{
    if (str == NULL || out_mac == NULL || strlen(str) != 17) {
        return false;
    }
    for (int i = 0; i < 6; i++) {
        int hi = hex_val(str[i * 3]);
        int lo = hex_val(str[i * 3 + 1]);
        if (hi < 0 || lo < 0) return false;
        if (i < 5 && str[i * 3 + 2] != ':') return false;
        out_mac[i] = (uint8_t)((hi << 4) | lo);
    }
    return true;
}

void lumo_ble_mac_format(const uint8_t mac[6], char out_str[18])
{
    if (mac == NULL || out_str == NULL) return;
    snprintf(out_str, 18, "%02X:%02X:%02X:%02X:%02X:%02X",
             mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
}

void lumo_ble_mac_from_nimble(const uint8_t nimble_val[6], uint8_t out_mac[6])
{
    if (nimble_val == NULL || out_mac == NULL) return;
    for (int i = 0; i < 6; i++) {
        out_mac[i] = nimble_val[5 - i];
    }
}

uint8_t band_slots_apply_whitelist(const lumo_band_whitelist_entry_t *entries, size_t count)
{
    uint8_t changed_mask = 0;

    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        const lumo_band_whitelist_entry_t *match = NULL;
        for (size_t e = 0; e < count; e++) {
            if (entries[e].active && entries[e].slot == (uint8_t)(i + 1U)) {
                match = &entries[e];
                break;
            }
        }
        lumo_band_slot_t *s = &g_band_slots[i];
        if (match == NULL) {
            if (s->configured) {
                memset(s, 0, sizeof(*s));
                s->slot_index = (uint8_t)(i + 1U);
                lumo_ai_slot_unassign(i);
                changed_mask |= (uint8_t)(1U << i);
            }
            continue;
        }
        if (!s->configured || memcmp(s->mac, match->mac, 6) != 0) {
            memset(s, 0, sizeof(*s));
            s->slot_index = (uint8_t)(i + 1U);
            s->configured = true;
            s->whitelisted = true;
            memcpy(s->mac, match->mac, 6);
            s->wear_mode = match->wear_mode;
            lumo_ai_slot_assign(i, match->mac, match->wear_mode);
            changed_mask |= (uint8_t)(1U << i);
        } else {
            s->whitelisted = true;
            if (s->wear_mode != match->wear_mode) {
                s->wear_mode = match->wear_mode;
                lumo_ai_slot_assign(i, match->mac, match->wear_mode);
            }
        }
    }
    return changed_mask;
}

int band_slots_find_by_mac(const uint8_t mac[6])
{
    if (mac == NULL) return -1;
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        if (g_band_slots[i].configured && memcmp(g_band_slots[i].mac, mac, 6) == 0) {
            return (int)i;
        }
    }
    return -1;
}

int band_slots_find_free_slot(void)
{
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        if (!g_band_slots[i].configured) {
            return (int)i;
        }
    }
    return -1;
}

void band_slot_set_connected(uint8_t slot_idx, bool connected)
{
    if (slot_idx >= LUMO_BAND_MAX_SLOTS) return;
    lumo_band_slot_t *s = &g_band_slots[slot_idx];
    s->ble_connected = connected;
    if (!connected) {
        s->ble_bonded = false;
        s->state = BAND_STATE_SENSOR_OFFLINE;
        s->diagnostic.state = BAND_STATE_SENSOR_OFFLINE;
    }
}

void band_slot_set_bonded(uint8_t slot_idx, bool bonded)
{
    if (slot_idx >= LUMO_BAND_MAX_SLOTS) return;
    g_band_slots[slot_idx].ble_bonded = bonded;
}

void band_slot_set_activity_day(uint8_t slot_idx, uint32_t yyyymmdd)
{
    if (slot_idx >= LUMO_BAND_MAX_SLOTS || yyyymmdd == 0) return;
    lumo_band_slot_t *s = &g_band_slots[slot_idx];
    if (s->activity_day != yyyymmdd) {
        s->activity_day = yyyymmdd;
        s->active_ms = 0;
        s->activity_minutes = 0;
        s->last_move_sample_ms = 0;
    }
}

void band_slot_update_telemetry(uint8_t slot_idx,
                                uint8_t state,
                                uint8_t heart_rate,
                                uint16_t steps,
                                uint8_t battery,
                                uint16_t magnitude_x100,
                                uint16_t peak_x100,
                                uint64_t now_ms)
{
    if (slot_idx >= LUMO_BAND_MAX_SLOTS) return;
    lumo_band_slot_t *s = &g_band_slots[slot_idx];
    s->state = (band_state_t)state;
    s->heart_rate = heart_rate;
    if (battery <= 100) {
        s->battery = battery;
    }
    s->magnitude_x100 = magnitude_x100;
    s->peak_x100 = peak_x100;
    s->last_update_ms = now_ms;
    const uint16_t step_delta = (uint16_t)(steps - s->prev_steps);
    if (state == BAND_STATE_MOVE || (step_delta > 0 && step_delta < 128)) {
        if (s->last_move_sample_ms > 0 && now_ms > s->last_move_sample_ms) {
            uint64_t dt = now_ms - s->last_move_sample_ms;
            if (dt <= 10000ULL) {
                s->active_ms += dt;
                s->activity_minutes = (uint16_t)(s->active_ms / 60000ULL);
            }
        }
        s->last_move_sample_ms = now_ms;
    } else {
        s->last_move_sample_ms = 0;
    }
    s->steps = steps;
    s->prev_steps = steps;

    s->diagnostic.has_sample = true;
    if (!s->diagnostic.has_diagnostic) {
        s->diagnostic.state = state;
        s->diagnostic.magnitude_x100 = magnitude_x100;
    }
    s->diagnostic.peak_x100 = peak_x100;
    s->diagnostic.received_at_ms = now_ms;

    const bool ai_pending_active = s->ai_pending && (now_ms - s->ai_pending_ms) < 2500ULL;
    const bool diag_stream_active = s->diagnostic.has_diagnostic &&
                                    s->diagnostic.diagnostic_at_ms > 0 &&
                                    (now_ms - s->diagnostic.diagnostic_at_ms) <= 2500ULL;
    const bool ai_suppressed_recent =
        s->ai_ready && s->ai_suppressed && (now_ms - s->ai_evaluated_ms) < 10000ULL;
    if (state == BAND_STATE_IMPACT_WAIT && diag_stream_active &&
        !s->ai_pending && !ai_suppressed_recent) {
        s->ai_pending = true;
        s->ai_pending_ms = now_ms;
    }
    if (!ai_suppressed_recent &&
        (state == BAND_STATE_FALL_CONFIRMED ||
         (state == BAND_STATE_IMPACT_WAIT && !ai_pending_active && !diag_stream_active))) {
        if ((now_ms - s->last_fall_trigger_ms) >= 30000ULL || s->last_fall_trigger_ms == 0) {
            s->pending_fall = true;
            s->pending_fall_is_critical = (state == BAND_STATE_FALL_CONFIRMED);
            s->pending_fall_class = (state == BAND_STATE_FALL_CONFIRMED)
                                  ? LUMO_AI_CLASS_CRITICAL_FALL : LUMO_AI_CLASS_SOFT_FALL_RECOVER;
            s->pending_fall_conf = 80;
            s->last_fall_trigger_ms = now_ms;
        }
    }
}

void band_slot_update_diagnostic(uint8_t slot_idx,
                                 uint8_t state,
                                 uint16_t seq,
                                 uint16_t age_ms,
                                 const int16_t accel[3],
                                 const int16_t gyro[3],
                                 uint16_t mag_x100,
                                 uint64_t now_ms)
{
    if (slot_idx >= LUMO_BAND_MAX_SLOTS || accel == NULL || gyro == NULL) return;
    lumo_band_slot_t *s = &g_band_slots[slot_idx];
    s->diagnostic.has_diagnostic = true;
    s->diagnostic.has_sample = true;
    s->diagnostic.state = state;
    s->diagnostic.sequence = seq;
    s->diagnostic.sensor_age_ms = age_ms;
    memcpy(s->diagnostic.accel_raw, accel, sizeof(s->diagnostic.accel_raw));
    memcpy(s->diagnostic.gyro_raw, gyro, sizeof(s->diagnostic.gyro_raw));
    s->diagnostic.magnitude_x100 = mag_x100;
    s->diagnostic.diagnostic_at_ms = now_ms;
    s->diagnostic.received_at_ms = now_ms;
    s->last_update_ms = now_ms;
}

void band_slot_mark_impact_pending(uint8_t slot_idx, uint64_t now_ms)
{
    if (slot_idx >= LUMO_BAND_MAX_SLOTS) return;
    lumo_band_slot_t *s = &g_band_slots[slot_idx];
    s->ai_ready = false;
    s->ai_pending = true;
    s->ai_suppressed = false;
    s->ai_pending_ms = now_ms;
}

void band_slot_update_ai(uint8_t slot_idx, const lumo_ai_dual_result_t *res, uint64_t now_ms)
{
    if (slot_idx >= LUMO_BAND_MAX_SLOTS || res == NULL) return;
    lumo_band_slot_t *s = &g_band_slots[slot_idx];
    s->ai_class = (uint8_t)res->final_class;
    s->ai_confidence_pct = res->final_confidence_pct;
    s->ai_suppressed = res->should_suppress_alarm;
    s->ai_evaluated_ms = now_ms;
    size_t cpy = 0;
    while (cpy + 1U < sizeof(s->ai_commentary) && res->commentary[cpy] != '\0') { s->ai_commentary[cpy] = res->commentary[cpy]; cpy++; }
    s->ai_commentary[cpy] = '\0';
    s->ai_pending = false;
    s->ai_ready = true;

    if (!res->should_suppress_alarm &&
        (res->final_class == LUMO_AI_CLASS_CRITICAL_FALL ||
         res->final_class == LUMO_AI_CLASS_SOFT_FALL_RECOVER)) {
        s->pending_fall = true;
        s->pending_fall_is_critical = (res->final_class == LUMO_AI_CLASS_CRITICAL_FALL);
        s->pending_fall_class = (uint8_t)res->final_class;
        s->pending_fall_conf = res->final_confidence_pct;
        s->last_fall_trigger_ms = now_ms;
    }
}

bool band_slot_consume_pending_fall(uint8_t slot_idx,
                                    bool *out_is_critical,
                                    uint8_t *out_ai_class,
                                    uint8_t *out_ai_conf)
{
    if (slot_idx >= LUMO_BAND_MAX_SLOTS) return false;
    lumo_band_slot_t *s = &g_band_slots[slot_idx];
    PENDING_LOCK();
    if (!s->pending_fall) {
        PENDING_UNLOCK();
        return false;
    }
    s->pending_fall = false;
    if (out_is_critical) *out_is_critical = s->pending_fall_is_critical;
    if (out_ai_class) *out_ai_class = s->pending_fall_class;
    if (out_ai_conf) *out_ai_conf = s->pending_fall_conf;
    PENDING_UNLOCK();
    return true;
}

void band_slots_clear_all_pending_falls(void)
{
    PENDING_LOCK();
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        g_band_slots[i].pending_fall = false;
    }
    PENDING_UNLOCK();
}

uint8_t band_slots_configured_count(void)
{
    uint8_t count = 0;
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        if (g_band_slots[i].configured) count++;
    }
    return count;
}
