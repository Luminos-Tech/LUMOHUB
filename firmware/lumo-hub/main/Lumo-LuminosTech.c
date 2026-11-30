#include "sdkconfig.h"
#include "esp_app_desc.h"
#include "esp_log.h"

#include "lumo_runtime.h"
#include "lumo_version.h"

/* Zero-UI hardware configuration (OLED removed permanently since v0.5.1-test-no-oled). */
static const lumo_feature_config_t FEATURES = {
    .storage = true,
    .microphone = true,
    .microphone_level_log = false,
    .microphone_record_test = false,
    .button = true,
    .audio = true,
    .network = true,
    .server_events = true,
    .voice_assistant = true,
};

static void print_firmware_version(void)
{
    const esp_app_desc_t *app_desc = esp_app_get_description();
    ESP_LOGI("LUMO", "=========================================================");
    ESP_LOGI("LUMO", "  LUMO HUB v2.1 (Phase 1.5 - Zero-UI, no OLED)");
    ESP_LOGI("LUMO", "  App=%s Ver=%s IDF=%s FW=%s",
             app_desc->project_name, app_desc->version,
             app_desc->idf_ver, LUMO_FW_VERSION_STRING);
    ESP_LOGI("LUMO", "  Storage=LittleFS | BLE=NimBLE(MAX_CONN=%d, 2 slots)",
             CONFIG_BT_NIMBLE_MAX_CONNECTIONS);
    ESP_LOGI("LUMO", "=========================================================");
}

void app_main(void)
{
    print_firmware_version();
    lumo_runtime_start(&FEATURES);
}
