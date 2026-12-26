#include "lumo_config_store.h"

#include <stdio.h>
#include <string.h>

#include "net/lumo_hmac.h"

#ifdef ESP_PLATFORM
#include "sdkconfig.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
static portMUX_TYPE s_settings_lock = portMUX_INITIALIZER_UNLOCKED;
#include "nvs.h"
#include "nvs_flash.h"
#endif

static const char *TAG = "LUMO_CFG";

void lumo_config_snapshot(const lumo_hub_config_t *cfg, lumo_hub_config_t *copy)
{
#ifdef ESP_PLATFORM
    portENTER_CRITICAL(&s_settings_lock);
#endif
    *copy = *cfg;
#ifdef ESP_PLATFORM
    portEXIT_CRITICAL(&s_settings_lock);
#endif
}

void lumo_config_update_settings(lumo_hub_config_t *cfg, const lumo_hub_config_t *settings)
{
#ifdef ESP_PLATFORM
    portENTER_CRITICAL(&s_settings_lock);
#endif
    cfg->speaker_volume = settings->speaker_volume;
    cfg->led_brightness = settings->led_brightness;
    cfg->grace_period_sec = settings->grace_period_sec;
    cfg->quiet_hours_enabled = settings->quiet_hours_enabled;
    cfg->quiet_start_min = settings->quiet_start_min;
    cfg->quiet_end_min = settings->quiet_end_min;
    memcpy(cfg->bands, settings->bands, sizeof(cfg->bands));
#ifdef ESP_PLATFORM
    portEXIT_CRITICAL(&s_settings_lock);
#endif
}

bool lumo_claim_pin_is_valid(const char *pin)
{
    if (pin == NULL || strlen(pin) != 8U) {
        return false;
    }
    for (size_t i = 0; i < 8U; i++) {
        char c = pin[i];
        bool ok = (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z');
        if (!ok) {
            return false;
        }
    }
    return true;
}

void lumo_config_set_defaults(lumo_hub_config_t *cfg)
{
    if (cfg == NULL) return;
    memset(cfg, 0, sizeof(*cfg));
#ifdef ESP_PLATFORM
    snprintf(cfg->backend_base_url, sizeof(cfg->backend_base_url), "%s", CONFIG_LUMO_BACKEND_BASE_URL);
    snprintf(cfg->serial_code, sizeof(cfg->serial_code), "%s", CONFIG_LUMO_DEVICE_SERIAL);
    if (strlen(CONFIG_LUMO_DEVICE_SECRET_HEX) == 64 &&
        lumo_hmac_hex_to_bytes(CONFIG_LUMO_DEVICE_SECRET_HEX, cfg->device_secret, 32)) {
        cfg->has_secret = true;
    }
    if (lumo_claim_pin_is_valid(CONFIG_LUMO_CLAIM_PIN)) {
        snprintf(cfg->claim_pin, sizeof(cfg->claim_pin), "%s", CONFIG_LUMO_CLAIM_PIN);
        cfg->has_claim_pin = true;
    }
#else
    snprintf(cfg->backend_base_url, sizeof(cfg->backend_base_url), "http://192.168.1.50:8000");
    snprintf(cfg->serial_code, sizeof(cfg->serial_code), "LH2-DEV00001");
#endif
    cfg->speaker_volume = 80;
    cfg->led_brightness = 70;
    cfg->grace_period_sec = 20;
    cfg->quiet_hours_enabled = true;
    cfg->quiet_start_min = 21U * 60U + 30U;
    cfg->quiet_end_min = 6U * 60U;
}

bool lumo_parse_hhmm(const char *hhmm, uint16_t *out_minutes)
{
    if (hhmm == NULL || out_minutes == NULL || strlen(hhmm) != 5 || hhmm[2] != ':') {
        return false;
    }
    if (hhmm[0] < '0' || hhmm[0] > '9' || hhmm[1] < '0' || hhmm[1] > '9' ||
        hhmm[3] < '0' || hhmm[3] > '9' || hhmm[4] < '0' || hhmm[4] > '9') {
        return false;
    }
    int hh = (hhmm[0] - '0') * 10 + (hhmm[1] - '0');
    int mm = (hhmm[3] - '0') * 10 + (hhmm[4] - '0');
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return false;
    *out_minutes = (uint16_t)(hh * 60 + mm);
    return true;
}

bool lumo_is_quiet_hours_active(bool enabled,
                                uint16_t start_min,
                                uint16_t end_min,
                                uint16_t local_now_min)
{
    if (!enabled) return false;
    if (start_min <= end_min) {
        return local_now_min >= start_min && local_now_min < end_min;
    }
    return local_now_min >= start_min || local_now_min < end_min;
}

bool lumo_derive_ws_url(const char *http_base, char *out_ws_url, size_t out_len)
{
    if (http_base == NULL || out_ws_url == NULL || out_len == 0) return false;
    const char *rest = NULL;
    const char *scheme = NULL;
    if (strncmp(http_base, "https://", 8) == 0) {
        scheme = "wss://";
        rest = http_base + 8;
    } else if (strncmp(http_base, "http://", 7) == 0) {
        scheme = "ws://";
        rest = http_base + 7;
    } else {
        return false;
    }
    size_t rlen = strlen(rest);
    while (rlen > 0 && rest[rlen - 1] == '/') rlen--;
    if (rlen == 0) return false;
    int n = snprintf(out_ws_url, out_len, "%s%.*s/ws/lumo", scheme, (int)rlen, rest);
    return n > 0 && (size_t)n < out_len;
}

bool lumo_config_store_load(lumo_hub_config_t *cfg)
{
    if (cfg == NULL) return false;
    lumo_config_set_defaults(cfg);
#ifdef ESP_PLATFORM
    nvs_handle_t nvs;
    if (nvs_open("lumo_cfg", NVS_READONLY, &nvs) == ESP_OK) {
        size_t sz = sizeof(cfg->backend_base_url);
        (void)nvs_get_str(nvs, "base_url", cfg->backend_base_url, &sz);
        sz = sizeof(cfg->serial_code);
        (void)nvs_get_str(nvs, "serial", cfg->serial_code, &sz);

        uint8_t u8 = 0;
        if (nvs_get_u8(nvs, "vol", &u8) == ESP_OK && u8 <= 100) cfg->speaker_volume = u8;
        if (nvs_get_u8(nvs, "led", &u8) == ESP_OK && u8 <= 100) cfg->led_brightness = u8;
        if (nvs_get_u8(nvs, "grace", &u8) == ESP_OK && u8 >= 10 && u8 <= 30) cfg->grace_period_sec = u8;
        if (nvs_get_u8(nvs, "qh_en", &u8) == ESP_OK) cfg->quiet_hours_enabled = (u8 != 0);

        uint16_t u16 = 0;
        if (nvs_get_u16(nvs, "qh_s", &u16) == ESP_OK && u16 < 1440) cfg->quiet_start_min = u16;
        if (nvs_get_u16(nvs, "qh_e", &u16) == ESP_OK && u16 < 1440) cfg->quiet_end_min = u16;

        size_t bsz = sizeof(cfg->bands);
        if (nvs_get_blob(nvs, "bands", cfg->bands, &bsz) == ESP_OK && bsz != sizeof(cfg->bands)) {
            memset(cfg->bands, 0, sizeof(cfg->bands));
        }
        nvs_close(nvs);
    }

    if (nvs_open("lumo_sec", NVS_READONLY, &nvs) == ESP_OK) {
        size_t ssz = sizeof(cfg->device_secret);
        if (nvs_get_blob(nvs, "secret", cfg->device_secret, &ssz) == ESP_OK && ssz == 32) {
            cfg->has_secret = true;
        }
        char pin_buf[16] = {0};
        size_t psz = sizeof(pin_buf);
        if (nvs_get_str(nvs, "claim_pin", pin_buf, &psz) == ESP_OK &&
            lumo_claim_pin_is_valid(pin_buf)) {
            snprintf(cfg->claim_pin, sizeof(cfg->claim_pin), "%s", pin_buf);
            cfg->has_claim_pin = true;
        }
        memset(pin_buf, 0, sizeof(pin_buf));
        nvs_close(nvs);
    }
    ESP_LOGI(TAG, "Config loaded: serial=%s url=%s has_secret=%d has_claim_pin=%d vol=%u led=%u grace=%us",
             cfg->serial_code, cfg->backend_base_url, (int)cfg->has_secret,
             (int)cfg->has_claim_pin,
             cfg->speaker_volume, cfg->led_brightness, cfg->grace_period_sec);
#else
    (void)TAG;
#endif
    return true;
}

bool lumo_config_store_save(const lumo_hub_config_t *cfg)
{
    if (cfg == NULL) return false;
#ifdef ESP_PLATFORM
    nvs_handle_t nvs;
    if (nvs_open("lumo_cfg", NVS_READWRITE, &nvs) != ESP_OK) return false;
    esp_err_t err = nvs_set_str(nvs, "base_url", cfg->backend_base_url);
    if (err == ESP_OK) err = nvs_set_str(nvs, "serial", cfg->serial_code);
    if (err == ESP_OK) err = nvs_set_u8(nvs, "vol", cfg->speaker_volume);
    if (err == ESP_OK) err = nvs_set_u8(nvs, "led", cfg->led_brightness);
    if (err == ESP_OK) err = nvs_set_u8(nvs, "grace", cfg->grace_period_sec);
    if (err == ESP_OK) err = nvs_set_u8(nvs, "qh_en", cfg->quiet_hours_enabled ? 1 : 0);
    if (err == ESP_OK) err = nvs_set_u16(nvs, "qh_s", cfg->quiet_start_min);
    if (err == ESP_OK) err = nvs_set_u16(nvs, "qh_e", cfg->quiet_end_min);
    if (err == ESP_OK) err = nvs_set_blob(nvs, "bands", cfg->bands, sizeof(cfg->bands));
    if (err == ESP_OK) err = nvs_commit(nvs);
    nvs_close(nvs);
    return err == ESP_OK;
#else
    return true;
#endif
}

bool lumo_config_store_save_secret(const uint8_t secret[32])
{
    if (secret == NULL) return false;
#ifdef ESP_PLATFORM
    nvs_handle_t nvs;
    if (nvs_open("lumo_sec", NVS_READWRITE, &nvs) != ESP_OK) return false;
    esp_err_t err = nvs_set_blob(nvs, "secret", secret, 32);
    if (err == ESP_OK) err = nvs_commit(nvs);
    nvs_close(nvs);
    return err == ESP_OK;
#else
    return true;
#endif
}

bool lumo_config_store_save_claim_pin(const char *claim_pin)
{
    if (!lumo_claim_pin_is_valid(claim_pin)) return false;
#ifdef ESP_PLATFORM
    nvs_handle_t nvs;
    if (nvs_open("lumo_sec", NVS_READWRITE, &nvs) != ESP_OK) return false;
    esp_err_t err = nvs_set_str(nvs, "claim_pin", claim_pin);
    if (err == ESP_OK) err = nvs_commit(nvs);
    nvs_close(nvs);
    return err == ESP_OK;
#else
    return true;
#endif
}
