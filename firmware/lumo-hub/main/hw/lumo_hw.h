#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef ESP_PLATFORM
#include "esp_err.h"
#else
typedef int esp_err_t;
#ifndef ESP_OK
#define ESP_OK 0
#endif
#endif

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_LED_BATTERY_CAP_PCT 40U

typedef enum {
    LUMO_LED_IDLE = 0,
    LUMO_LED_CHECKIN_GREEN,
    LUMO_LED_LISTENING_BLUE,
    LUMO_LED_THINKING_CYAN,
    LUMO_LED_GRACE_AMBER,
    LUMO_LED_ALARM_RED,
    LUMO_LED_ALARM_RED_SLOW,
    LUMO_LED_PAIR_PURPLE,
    LUMO_LED_MIC_MUTED,
    LUMO_LED_OFFLINE_AMBER,
    LUMO_LED_SELF_TEST,
} lumo_led_pattern_t;

typedef struct {
    uint32_t battery_mv;
    uint8_t battery_pct;
    bool is_charging_ac;
    bool mic_muted_hw;
} lumo_power_status_t;

/* Host-testable Spec §5.2 helpers */
uint8_t lumo_hw_effective_led_brightness(uint8_t configured_pct, bool is_charging_ac);
uint8_t lumo_hw_battery_mv_to_pct(uint32_t mv);
uint32_t lumo_hw_adc_divider_mv(uint32_t adc_mv, uint32_t r_top_kohm, uint32_t r_bot_kohm);
uint32_t lumo_hw_median_u32(const uint32_t *samples, size_t count);

esp_err_t lumo_hw_init(void);
bool lumo_hw_is_ok(void);
bool lumo_hw_is_mic_muted(void);
void lumo_hw_read_power(uint8_t *battery_pct, bool *is_charging_ac);
void lumo_hw_read_power_detail(lumo_power_status_t *out);
void lumo_hw_set_led(lumo_led_pattern_t pattern, uint8_t configured_brightness_pct);
void lumo_hw_refresh_led_power_cap(uint8_t configured_brightness_pct);
lumo_led_pattern_t lumo_hw_get_led_pattern(void);
uint8_t lumo_hw_get_last_effective_brightness(void);

#ifdef __cplusplus
}
#endif
