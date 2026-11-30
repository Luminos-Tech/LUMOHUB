#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#include "esp_err.h"
#include "lumo_band_policy.h"
#include "lumo_band_state.h"

#ifdef __cplusplus
extern "C" {
#endif

esp_err_t lumo_band_central_start(void);
void lumo_band_central_apply_whitelist(const lumo_band_whitelist_entry_t *entries, size_t count);
bool lumo_band_central_start_pair_mode(uint32_t duration_ms);
void lumo_band_central_stop_pair_mode(void);
bool lumo_band_central_is_pairing(void);
bool lumo_band_central_consume_discovered(lumo_band_discovered_t *out);
uint8_t lumo_band_central_paired_count(void);
void lumo_band_get_diagnostic(uint8_t slot_idx, lumo_band_diagnostic_t *snapshot);

#ifdef __cplusplus
}
#endif
