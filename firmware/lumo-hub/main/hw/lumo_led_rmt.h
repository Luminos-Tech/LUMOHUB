#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "hw/lumo_hw.h"

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Compute GRB color tuples and effective brightness (clamped <= 40% on battery)
 * for Halo (GPIO48) and Base (GPIO47) WS2812B LED rings.
 */
void lumo_led_encode_pattern(lumo_led_pattern_t pattern,
                             uint8_t configured_pct,
                             bool is_charging_ac,
                             uint8_t out_halo_grb[3],
                             uint8_t out_base_grb[3],
                             uint8_t *out_eff_pct);

esp_err_t lumo_led_rmt_init(void);
void lumo_led_rmt_apply(lumo_led_pattern_t pattern, uint8_t configured_pct, bool is_charging_ac);

#ifdef __cplusplus
}
#endif
