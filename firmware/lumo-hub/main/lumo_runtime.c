#include "lumo_runtime.h"

#include "esp_err.h"
#include "esp_log.h"
#include "esp_partition.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "nvs_flash.h"
#include "sdkconfig.h"

#include "audio/audio_player.h"
#include "ble/lumo_band_central.h"
#include "ble/lumo_band_state.h"
#include "fsm/lumo_hub_fsm.h"
#include "hw/lumo_hw.h"
#include "mic/mic.h"
#include "net/lumo_config_store.h"
#include "net/lumo_event_queue.h"
#include "net/lumo_lte_pppos.h"
#include "net/lumo_time.h"
#include "net/lumo_ws_v2.h"
#include "ota/lumo_ota.h"
#include "storage/lumo_storage.h"
#include "wifi/lumo_ble_prov.h"
#include "wifi/wifi_manager.h"

#define AUDIO_BCLK_GPIO 5
#define AUDIO_LRCK_GPIO 4
#define AUDIO_DATA_GPIO 6
#define MIC_BCLK_GPIO   15
#define MIC_WS_GPIO     16
#define MIC_DATA_GPIO   17

static const char *TAG = "LUMO_RUNTIME";
static lumo_hub_config_t s_hub_cfg;

static esp_err_t init_nvs_storage(void)
{
#if CONFIG_NVS_ENCRYPTION
    /* Keys live in the encrypted nvs_key partition (flash encryption protects them). */
    const esp_partition_t *keys = esp_partition_find_first(
        ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_NVS_KEYS, NULL);
    if (keys == NULL) return ESP_ERR_NOT_FOUND;
    nvs_sec_cfg_t cfg;
    esp_err_t kerr = nvs_flash_read_security_cfg(keys, &cfg);
    if (kerr == ESP_ERR_NVS_KEYS_NOT_INITIALIZED) {
        kerr = nvs_flash_generate_keys(keys, &cfg);
    }
    if (kerr != ESP_OK) return kerr;
    esp_err_t err = nvs_flash_secure_init(&cfg);
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        err = nvs_flash_erase();
        if (err == ESP_OK) err = nvs_flash_secure_init(&cfg);
    }
    return err;
#else
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        err = nvs_flash_erase();
        if (err == ESP_OK) err = nvs_flash_init();
    }
    return err;
#endif
}

static void halt_forever(const char *msg, esp_err_t err)
{
    ESP_LOGE(TAG, "%s: %s", msg, esp_err_to_name(err));
    lumo_ota_reject_failed_boot();
    for (;;) vTaskDelay(pdMS_TO_TICKS(1000));
}

void lumo_runtime_start(const lumo_feature_config_t *features)
{
    if (features == NULL) halt_forever("Feature config missing", ESP_ERR_INVALID_ARG);

    esp_err_t err = init_nvs_storage();
    if (err != ESP_OK) halt_forever("NVS init failed", err);

    (void)lumo_config_store_load(&s_hub_cfg);
    (void)lumo_ota_boot_check();

    if (features->storage) {
        err = lumo_storage_init();
        if (err != ESP_OK) halt_forever("LittleFS init failed", err);
    }

    lumo_event_queue_init(LUMO_EVENT_QUEUE_PATH);
    lumo_band_slots_init();

    err = lumo_hw_init();
    if (err != ESP_OK) halt_forever("HW HAL init failed", err);

    if (features->audio) {
        err = audio_init(AUDIO_BCLK_GPIO, AUDIO_LRCK_GPIO, AUDIO_DATA_GPIO);
        if (err != ESP_OK) halt_forever("Audio I2S init failed", err);
        audio_set_default_volume(s_hub_cfg.speaker_volume);
    }

    if (features->microphone) {
        const mic_config_t mcfg = {
            .sample_rate = 16000,
            .frame_ms = 100,
            .bck_io_num = MIC_BCLK_GPIO,
            .ws_io_num = MIC_WS_GPIO,
            .data_in_num = MIC_DATA_GPIO,
        };
        err = mic_init(&mcfg);
        if (err != ESP_OK) halt_forever("Mic I2S init failed", err);
    }

    lumo_ws_v2_callbacks_t ws_cbs;
    err = lumo_hub_fsm_start(&s_hub_cfg, &ws_cbs);
    if (err != ESP_OK) halt_forever("Hub FSM failed", err);

    const bool needs_setup = features->network && !wifi_has_saved_credentials();
    if (features->network) {
        (void)lumo_uplink_start_supervisor();
        lumo_time_init();
    }

    // ESP-IDF's BLE provisioning owns the NimBLE host during first setup.
    // Start central immediately when credentials already exist, even if the network is down.
    if (needs_setup) {
        lumo_hub_fsm_set_provisioning_active(true);
        if (lumo_ble_prov_run(&s_hub_cfg, CONFIG_LUMO_BLE_PROV_TIMEOUT_SEC * 1000U) !=
            LUMO_PROV_STATE_STA_READY) {
            ESP_LOGW(TAG, "Starting Captive Portal LUMO-SETUP-XXXX fallback");
            wifi_start_config_portal();
        }
        lumo_hub_fsm_set_provisioning_active(false);
    }

    err = lumo_band_central_start();
    bool ble_ok = (err == ESP_OK);
    if (!ble_ok) ESP_LOGE(TAG, "BLE central failed: %s", esp_err_to_name(err));
    else lumo_band_central_apply_whitelist(s_hub_cfg.bands, LUMO_BAND_MAX_SLOTS);

    if (features->network && !needs_setup) (void)wifi_try_connect_saved(0);

    if (features->network && features->server_events) {
        err = lumo_ws_v2_start(&s_hub_cfg, &ws_cbs);
        if (err != ESP_OK) ESP_LOGE(TAG, "WS v2 start failed: %s", esp_err_to_name(err));
    }

    ESP_LOGI(TAG, "LUMO Hub v2 runtime online (Zero-UI, no OLED)");
    for (;;) {
        vTaskDelay(pdMS_TO_TICKS(10000));
        lumo_hub_config_t settings;
        lumo_config_snapshot(&s_hub_cfg, &settings);
        lumo_hw_refresh_led_power_cap(settings.led_brightness);
        lumo_ota_tick_health(true, lumo_hw_is_ok(), ble_ok,
                             lumo_uplink_is_online() && lumo_ws_v2_is_ready());
    }
}
