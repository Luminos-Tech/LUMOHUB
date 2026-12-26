/**
 * @file lumo_led_rmt.c
 * @brief WS2812B Halo (GPIO48) & Base (GPIO47) encoder + RMT TX driver (<=40% battery cap).
 */
#include "hw/lumo_led_rmt.h"

#include <string.h>

#ifdef ESP_PLATFORM
#include "sdkconfig.h"
#include "esp_log.h"
#if CONFIG_LUMO_LED_RMT_ENABLED
#include "driver/rmt_encoder.h"
#include "driver/rmt_tx.h"
#endif
static const char *TAG = "LED_RMT";
#endif

#define WS2812_RES_HZ   10000000U
#define MAX_RING_LEDS   24U

typedef struct {
    uint8_t g, r, b;
    bool light_base;
} pattern_color_t;

static pattern_color_t lookup_color(lumo_led_pattern_t p)
{
    switch (p) {
    case LUMO_LED_IDLE:           return (pattern_color_t){20,  10,  40,  false};
    case LUMO_LED_CHECKIN_GREEN:  return (pattern_color_t){210, 20,  40,  true};
    case LUMO_LED_LISTENING_BLUE: return (pattern_color_t){50,  0,   255, true};
    case LUMO_LED_THINKING_CYAN:  return (pattern_color_t){190, 0,   230, true};
    case LUMO_LED_GRACE_AMBER:    return (pattern_color_t){120, 255, 0,   true};
    case LUMO_LED_ALARM_RED:      return (pattern_color_t){0,   255, 0,   true};
    case LUMO_LED_ALARM_RED_SLOW: return (pattern_color_t){0,   140, 0,   true};
    case LUMO_LED_PAIR_PURPLE:    return (pattern_color_t){0,   160, 240, true};
    case LUMO_LED_MIC_MUTED:      return (pattern_color_t){40,  180, 0,   false};
    case LUMO_LED_OFFLINE_AMBER:  return (pattern_color_t){80,  210, 0,   false};
    case LUMO_LED_SELF_TEST:      return (pattern_color_t){180, 180, 180, true};
    default:                      return (pattern_color_t){0,   0,   0,   false};
    }
}

static uint8_t scale_chan(uint8_t c, uint8_t pct)
{
    return (uint8_t)(((uint32_t)c * (uint32_t)pct) / 100U);
}

void lumo_led_encode_pattern(lumo_led_pattern_t pattern,
                             uint8_t configured_pct,
                             bool is_charging_ac,
                             uint8_t out_halo_grb[3],
                             uint8_t out_base_grb[3],
                             uint8_t *out_eff_pct)
{
    uint8_t eff = lumo_hw_effective_led_brightness(configured_pct, is_charging_ac);
    pattern_color_t col = lookup_color(pattern);
    if (out_halo_grb) {
        out_halo_grb[0] = scale_chan(col.g, eff);
        out_halo_grb[1] = scale_chan(col.r, eff);
        out_halo_grb[2] = scale_chan(col.b, eff);
    }
    if (out_base_grb) {
        if (col.light_base) {
            out_base_grb[0] = scale_chan(col.g, eff);
            out_base_grb[1] = scale_chan(col.r, eff);
            out_base_grb[2] = scale_chan(col.b, eff);
        } else {
            memset(out_base_grb, 0, 3);
        }
    }
    if (out_eff_pct) *out_eff_pct = eff;
}

#if defined(ESP_PLATFORM) && CONFIG_LUMO_LED_RMT_ENABLED
static rmt_channel_handle_t s_halo_ch = NULL;
static rmt_channel_handle_t s_base_ch = NULL;
static rmt_encoder_handle_t s_halo_enc = NULL;
static rmt_encoder_handle_t s_base_enc = NULL;
static uint8_t s_halo_buf[MAX_RING_LEDS * 3U];
static uint8_t s_base_buf[MAX_RING_LEDS * 3U];

static esp_err_t init_strip_channel(int gpio_num, rmt_channel_handle_t *out_ch)
{
    rmt_tx_channel_config_t cfg = {
        .clk_src = RMT_CLK_SRC_DEFAULT,
        .gpio_num = gpio_num,
        .mem_block_symbols = 64,
        .resolution_hz = WS2812_RES_HZ,
        .trans_queue_depth = 4,
    };
    esp_err_t err = rmt_new_tx_channel(&cfg, out_ch);
    if (err == ESP_OK) err = rmt_enable(*out_ch);
    return err;
}

static void transmit_solid(rmt_channel_handle_t ch, rmt_encoder_handle_t enc, uint8_t *buf, size_t count, const uint8_t grb[3])
{
    if (!ch || !enc || count == 0U || count > MAX_RING_LEDS) return;
    for (size_t i = 0; i < count; i++) {
        buf[i * 3U + 0U] = grb[0];
        buf[i * 3U + 1U] = grb[1];
        buf[i * 3U + 2U] = grb[2];
    }
    rmt_transmit_config_t tx_cfg = {.loop_count = 0};
    if (rmt_transmit(ch, enc, buf, count * 3U, &tx_cfg) == ESP_OK) {
        if (rmt_tx_wait_all_done(ch, 50) != ESP_OK) {
            ESP_LOGW(TAG, "RMT tx wait timed out");
        }
    }
}
#endif

esp_err_t lumo_led_rmt_init(void)
{
#if defined(ESP_PLATFORM) && CONFIG_LUMO_LED_RMT_ENABLED
    if (s_halo_enc != NULL && s_base_enc != NULL) return ESP_OK;
    rmt_bytes_encoder_config_t bcfg = {
        .bit0 = {.duration0 = 3, .level0 = 1, .duration1 = 9, .level1 = 0},
        .bit1 = {.duration0 = 9, .level0 = 1, .duration1 = 3, .level1 = 0},
        .flags.msb_first = 1,
    };
    esp_err_t err = s_halo_enc ? ESP_OK : rmt_new_bytes_encoder(&bcfg, &s_halo_enc);
    if (err == ESP_OK && !s_base_enc) err = rmt_new_bytes_encoder(&bcfg, &s_base_enc);
    if (err != ESP_OK) {
        ESP_LOGW(TAG, "RMT WS2812 encoder init failed: %s", esp_err_to_name(err));
        return err;
    }
    if (init_strip_channel(CONFIG_LUMO_LED_HALO_GPIO, &s_halo_ch) != ESP_OK) {
        ESP_LOGW(TAG, "Halo RMT GPIO%d init failed", CONFIG_LUMO_LED_HALO_GPIO);
    }
    if (init_strip_channel(CONFIG_LUMO_LED_BASE_GPIO, &s_base_ch) != ESP_OK) {
        ESP_LOGW(TAG, "Base RMT GPIO%d init failed", CONFIG_LUMO_LED_BASE_GPIO);
    }
    ESP_LOGI(TAG, "WS2812B RMT ready: halo=GPIO%d(%d) base=GPIO%d(%d)",
             CONFIG_LUMO_LED_HALO_GPIO, CONFIG_LUMO_LED_HALO_COUNT,
             CONFIG_LUMO_LED_BASE_GPIO, CONFIG_LUMO_LED_BASE_COUNT);
#elif defined(ESP_PLATFORM)
    ESP_LOGI(TAG, "WS2812B physical RMT disabled (LOG/policy mode)");
#endif
    return ESP_OK;
}

void lumo_led_rmt_apply(lumo_led_pattern_t pattern, uint8_t configured_pct, bool is_charging_ac)
{
    uint8_t halo_grb[3], base_grb[3], eff = 0;
    lumo_led_encode_pattern(pattern, configured_pct, is_charging_ac, halo_grb, base_grb, &eff);
    (void)eff;
#if defined(ESP_PLATFORM) && CONFIG_LUMO_LED_RMT_ENABLED
    size_t n_halo = (CONFIG_LUMO_LED_HALO_COUNT > MAX_RING_LEDS) ? MAX_RING_LEDS : (size_t)CONFIG_LUMO_LED_HALO_COUNT;
    size_t n_base = (CONFIG_LUMO_LED_BASE_COUNT > MAX_RING_LEDS) ? MAX_RING_LEDS : (size_t)CONFIG_LUMO_LED_BASE_COUNT;
    transmit_solid(s_halo_ch, s_halo_enc, s_halo_buf, n_halo, halo_grb);
    transmit_solid(s_base_ch, s_base_enc, s_base_buf, n_base, base_grb);
#endif
}
