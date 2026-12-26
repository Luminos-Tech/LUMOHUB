#include "hw/lumo_hw.h"
#include "hw/lumo_led_rmt.h"

#ifdef ESP_PLATFORM
#include "sdkconfig.h"
#include "driver/gpio.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
static SemaphoreHandle_t s_led_mutex;
#if CONFIG_LUMO_POWER_SENSE_ENABLED
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#include "esp_adc/adc_oneshot.h"
#endif
static const char *TAG = "LUMO_HW";
#endif

#define ADC_MEDIAN_SAMPLES 8U
#define R_DIV_TOP_KOHM     100U
#define R_DIV_BOT_KOHM     100U

static lumo_led_pattern_t s_pattern = LUMO_LED_IDLE;
static uint8_t s_last_effective_brightness = 70;
static bool s_led_applied = false;
static bool s_hw_ready = false;

#if defined(ESP_PLATFORM) && CONFIG_LUMO_POWER_SENSE_ENABLED
static SemaphoreHandle_t s_adc_mutex;
static adc_oneshot_unit_handle_t s_adc_handle = NULL;
static adc_cali_handle_t s_adc_cali = NULL;
#endif

uint8_t lumo_hw_effective_led_brightness(uint8_t configured_pct, bool is_charging_ac)
{
    uint8_t pct = (configured_pct > 100U) ? 100U : configured_pct;
    if (!is_charging_ac && pct > LUMO_LED_BATTERY_CAP_PCT) {
        pct = LUMO_LED_BATTERY_CAP_PCT;
    }
    return pct;
}

uint8_t lumo_hw_battery_mv_to_pct(uint32_t mv)
{
    /* 1S2P 18650 Li-ion piecewise-linear discharge curve (3.20V=0% .. 4.20V=100%) */
    static const uint16_t k_mv[]  = {3200, 3450, 3600, 3720, 3850, 3980, 4100, 4200};
    static const uint8_t  k_pct[] = {   0,   10,   25,   45,   65,   80,   92,  100};
    if (mv <= k_mv[0]) return 0;
    if (mv >= k_mv[7]) return 100;
    for (int i = 1; i < 8; i++) {
        if (mv <= k_mv[i]) {
            uint32_t span_mv = (uint32_t)(k_mv[i] - k_mv[i - 1]);
            uint32_t span_pct = (uint32_t)(k_pct[i] - k_pct[i - 1]);
            return (uint8_t)(k_pct[i - 1] + ((mv - k_mv[i - 1]) * span_pct) / span_mv);
        }
    }
    return 100;
}

uint32_t lumo_hw_adc_divider_mv(uint32_t adc_mv, uint32_t r_top_kohm, uint32_t r_bot_kohm)
{
    if (r_bot_kohm == 0U) return adc_mv;
    return (adc_mv * (r_top_kohm + r_bot_kohm)) / r_bot_kohm;
}

uint32_t lumo_hw_median_u32(const uint32_t *samples, size_t count)
{
    if (samples == NULL || count == 0U) return 0U;
    uint32_t buf[16];
    size_t n = (count > 16U) ? 16U : count;
    for (size_t i = 0; i < n; i++) buf[i] = samples[i];
    for (size_t i = 1; i < n; i++) {
        uint32_t key = buf[i];
        size_t j = i;
        while (j > 0 && buf[j - 1U] > key) {
            buf[j] = buf[j - 1U];
            j--;
        }
        buf[j] = key;
    }
    if ((n & 1U) != 0U) return buf[n / 2U];
    return (buf[n / 2U - 1U] + buf[n / 2U]) / 2U;
}

#ifdef ESP_PLATFORM
static const char *pattern_name(lumo_led_pattern_t p)
{
    switch (p) {
    case LUMO_LED_IDLE:           return "IDLE";
    case LUMO_LED_CHECKIN_GREEN:  return "CHECKIN_GREEN";
    case LUMO_LED_LISTENING_BLUE: return "LISTENING_BLUE";
    case LUMO_LED_THINKING_CYAN:  return "THINKING_CYAN";
    case LUMO_LED_GRACE_AMBER:    return "GRACE_AMBER";
    case LUMO_LED_ALARM_RED:      return "ALARM_RED";
    case LUMO_LED_ALARM_RED_SLOW: return "ALARM_RED_SLOW";
    case LUMO_LED_PAIR_PURPLE:    return "PAIR_PURPLE";
    case LUMO_LED_MIC_MUTED:      return "MIC_MUTED";
    case LUMO_LED_OFFLINE_AMBER:  return "OFFLINE_AMBER";
    case LUMO_LED_SELF_TEST:      return "SELF_TEST";
    default:                      return "UNKNOWN";
    }
}
#endif

esp_err_t lumo_hw_init(void)
{
#ifdef ESP_PLATFORM
    if (s_hw_ready) return ESP_OK;

    s_led_mutex = xSemaphoreCreateMutex();
    if (!s_led_mutex) return ESP_ERR_NO_MEM;
    const int mute_gpio = CONFIG_LUMO_MIC_MUTE_GPIO;
    gpio_config_t mute_cfg = {
        .pin_bit_mask = (1ULL << mute_gpio),
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = (CONFIG_LUMO_MIC_MUTE_ACTIVE_LEVEL == 0) ? GPIO_PULLUP_ENABLE : GPIO_PULLUP_DISABLE,
        .pull_down_en = (CONFIG_LUMO_MIC_MUTE_ACTIVE_LEVEL == 1) ? GPIO_PULLDOWN_ENABLE : GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    esp_err_t err = gpio_config(&mute_cfg);
    if (err != ESP_OK) {
        ESP_LOGW(TAG, "Mic mute switch GPIO%d config failed: %s", mute_gpio, esp_err_to_name(err));
    }

#if CONFIG_LUMO_POWER_SENSE_ENABLED
    s_adc_mutex = xSemaphoreCreateMutex();
    if (!s_adc_mutex) return ESP_ERR_NO_MEM;
    gpio_config_t vbus_cfg = {
        .pin_bit_mask = (1ULL << CONFIG_LUMO_VBUS_GPIO),
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_ENABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    (void)gpio_config(&vbus_cfg);

    adc_oneshot_unit_init_cfg_t unit_cfg = {.unit_id = ADC_UNIT_1};
    adc_unit_t io_unit = ADC_UNIT_1;
    adc_channel_t ch = ADC_CHANNEL_0;
    if (adc_oneshot_io_to_channel(CONFIG_LUMO_BAT_ADC_GPIO, &io_unit, &ch) == ESP_OK) {
        unit_cfg.unit_id = io_unit;
        if (adc_oneshot_new_unit(&unit_cfg, &s_adc_handle) == ESP_OK) {
            adc_oneshot_chan_cfg_t ch_cfg = {.bitwidth = ADC_BITWIDTH_DEFAULT, .atten = ADC_ATTEN_DB_12};
            (void)adc_oneshot_config_channel(s_adc_handle, ch, &ch_cfg);
#if ADC_CALI_SCHEME_CURVE_FITTING_SUPPORTED
            adc_cali_curve_fitting_config_t cal_cfg = {
                .unit_id = io_unit, .chan = ch, .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT,
            };
            if (adc_cali_create_scheme_curve_fitting(&cal_cfg, &s_adc_cali) != ESP_OK) s_adc_cali = NULL;
#endif
        }
    }
#endif
    (void)lumo_led_rmt_init();
    s_hw_ready = true;
    ESP_LOGI(TAG, "HW HAL ready: mic_mute=GPIO%d(active=%d) halo=GPIO%d base=GPIO%d",
             CONFIG_LUMO_MIC_MUTE_GPIO, CONFIG_LUMO_MIC_MUTE_ACTIVE_LEVEL,
             CONFIG_LUMO_LED_HALO_GPIO, CONFIG_LUMO_LED_BASE_GPIO);
#else
    s_hw_ready = true;
#endif
    return ESP_OK;
}

bool lumo_hw_is_ok(void) { return s_hw_ready; }

bool lumo_hw_is_mic_muted(void)
{
#ifdef ESP_PLATFORM
    if (!s_hw_ready) return false;
    return gpio_get_level(CONFIG_LUMO_MIC_MUTE_GPIO) == CONFIG_LUMO_MIC_MUTE_ACTIVE_LEVEL;
#else
    return false;
#endif
}

void lumo_hw_read_power_detail(lumo_power_status_t *out)
{
    if (!out) return;
    out->battery_mv = 4200U;
    out->battery_pct = 100U;
    out->is_charging_ac = true;
    out->mic_muted_hw = lumo_hw_is_mic_muted();

#if defined(ESP_PLATFORM) && CONFIG_LUMO_POWER_SENSE_ENABLED
    out->is_charging_ac = (gpio_get_level(CONFIG_LUMO_VBUS_GPIO) == 1);
    if (s_adc_handle != NULL && s_adc_mutex && xSemaphoreTake(s_adc_mutex, pdMS_TO_TICKS(100)) == pdTRUE) {
        adc_unit_t io_unit = ADC_UNIT_1;
        adc_channel_t ch = ADC_CHANNEL_0;
        uint32_t mv_samples[ADC_MEDIAN_SAMPLES];
        size_t valid = 0;
        if (adc_oneshot_io_to_channel(CONFIG_LUMO_BAT_ADC_GPIO, &io_unit, &ch) == ESP_OK) {
            for (size_t i = 0; i < ADC_MEDIAN_SAMPLES; i++) {
                int raw = 0, cal_mv = 0;
                if (adc_oneshot_read(s_adc_handle, ch, &raw) == ESP_OK) {
                    if (s_adc_cali && adc_cali_raw_to_voltage(s_adc_cali, raw, &cal_mv) == ESP_OK && cal_mv >= 0) {
                        mv_samples[valid++] = (uint32_t)cal_mv;
                    } else {
                        mv_samples[valid++] = ((uint32_t)raw * 3100U) / 4095U;
                    }
                }
            }
        }
        xSemaphoreGive(s_adc_mutex);
        if (valid > 0U) {
            uint32_t adc_mv = lumo_hw_median_u32(mv_samples, valid);
            out->battery_mv = lumo_hw_adc_divider_mv(adc_mv, R_DIV_TOP_KOHM, R_DIV_BOT_KOHM);
            out->battery_pct = lumo_hw_battery_mv_to_pct(out->battery_mv);
        }
    }
#endif
}

void lumo_hw_read_power(uint8_t *battery_pct, bool *is_charging_ac)
{
    lumo_power_status_t st;
    lumo_hw_read_power_detail(&st);
    if (battery_pct) *battery_pct = st.battery_pct;
    if (is_charging_ac) *is_charging_ac = st.is_charging_ac;
}

static void apply_led(lumo_led_pattern_t pattern, uint8_t configured_brightness_pct, bool preserve_pattern)
{
    lumo_power_status_t st;
    lumo_hw_read_power_detail(&st);
    uint8_t eff = lumo_hw_effective_led_brightness(configured_brightness_pct, st.is_charging_ac);
#ifdef ESP_PLATFORM
    if (!s_led_mutex || xSemaphoreTake(s_led_mutex, pdMS_TO_TICKS(150)) != pdTRUE) return;
#endif
    if (preserve_pattern) pattern = s_pattern;
    if (!s_led_applied || s_pattern != pattern || s_last_effective_brightness != eff) {
        s_led_applied = true;
        s_pattern = pattern;
        s_last_effective_brightness = eff;
        lumo_led_rmt_apply(pattern, configured_brightness_pct, st.is_charging_ac);
#ifdef ESP_PLATFORM
        ESP_LOGI(TAG, "LED pattern=%s brightness=%u%% (ac=%d bat=%umV/%u%%)",
                 pattern_name(pattern), (unsigned)eff, (int)st.is_charging_ac,
                 (unsigned)st.battery_mv, (unsigned)st.battery_pct);
#endif
    }
#ifdef ESP_PLATFORM
    xSemaphoreGive(s_led_mutex);
#endif
}

void lumo_hw_set_led(lumo_led_pattern_t pattern, uint8_t configured_brightness_pct)
{
    apply_led(pattern, configured_brightness_pct, false);
}

void lumo_hw_refresh_led_power_cap(uint8_t configured_brightness_pct)
{
    apply_led(LUMO_LED_IDLE, configured_brightness_pct, true);
}

lumo_led_pattern_t lumo_hw_get_led_pattern(void) { return s_pattern; }
uint8_t lumo_hw_get_last_effective_brightness(void) { return s_last_effective_brightness; }
