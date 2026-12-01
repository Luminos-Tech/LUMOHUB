#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#include "ble/lumo_band_state.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    char backend_base_url[160];
    char serial_code[33];
    uint8_t device_secret[32];
    bool has_secret;
    char claim_pin[16];
    bool has_claim_pin;

    uint8_t speaker_volume;
    uint8_t led_brightness;
    uint8_t grace_period_sec;
    bool quiet_hours_enabled;
    uint16_t quiet_start_min;
    uint16_t quiet_end_min;

    lumo_band_whitelist_entry_t bands[LUMO_BAND_MAX_SLOTS];
} lumo_hub_config_t;

void lumo_config_set_defaults(lumo_hub_config_t *cfg);
void lumo_config_snapshot(const lumo_hub_config_t *cfg, lumo_hub_config_t *copy);
void lumo_config_update_settings(lumo_hub_config_t *cfg, const lumo_hub_config_t *settings);
bool lumo_claim_pin_is_valid(const char *pin);
bool lumo_parse_hhmm(const char *hhmm, uint16_t *out_minutes);
bool lumo_is_quiet_hours_active(bool enabled,
                                uint16_t start_min,
                                uint16_t end_min,
                                uint16_t local_now_min);
bool lumo_derive_ws_url(const char *http_base, char *out_ws_url, size_t out_len);

bool lumo_config_store_load(lumo_hub_config_t *cfg);
bool lumo_config_store_save(const lumo_hub_config_t *cfg);
bool lumo_config_store_save_secret(const uint8_t secret[32]);
bool lumo_config_store_save_claim_pin(const char *claim_pin);

#ifdef __cplusplus
}
#endif
