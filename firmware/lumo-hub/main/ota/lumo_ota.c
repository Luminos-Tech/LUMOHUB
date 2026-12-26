/**
 * @file lumo_ota.c
 * @brief Signed HTTPS OTA (ota_0/ota_1) with automatic rollback health gate.
 *
 * Image signature is enforced by Secure Boot v2 (CONFIG_SECURE_SIGNED_ON_UPDATE) when the
 * release overlay sdkconfig.defaults.prod_security is used; this module adds TLS, version
 * anti-downgrade and post-boot rollback.
 */
#include "ota/lumo_ota.h"

#include <string.h>

#include "sdkconfig.h"
#include "esp_app_desc.h"
#include "esp_crt_bundle.h"
#include "esp_https_ota.h"
#include "esp_log.h"
#include "esp_ota_ops.h"
#include "esp_partition.h"
#include "esp_system.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include "lumo_version.h"
#include "net/lumo_hmac.h"
#include "net/lumo_uplink.h"

static const char *TAG = "LUMO_OTA";
static lumo_ota_health_t s_health;

static uint64_t now_ms(void) { return (uint64_t)(esp_timer_get_time() / 1000ULL); }

static esp_err_t verify_staging_sha256(esp_https_ota_handle_t handle, const char *expected_hex)
{
    if (!expected_hex || expected_hex[0] == '\0') {
        ESP_LOGE(TAG, "OTA manifest SHA-256 required");
        return ESP_ERR_INVALID_ARG;
    }
    uint8_t expected[32];
    if (strlen(expected_hex) != 64U || !lumo_hmac_hex_to_bytes(expected_hex, expected, sizeof(expected))) {
        ESP_LOGE(TAG, "OTA manifest SHA-256 malformed");
        return ESP_ERR_INVALID_ARG;
    }
    const int img_len = esp_https_ota_get_image_len_read(handle);
    const esp_partition_t *part = esp_ota_get_next_update_partition(NULL);
    if (img_len <= 0 || part == NULL || (size_t)img_len > part->size) {
        ESP_LOGE(TAG, "Invalid staged OTA image size=%d", img_len);
        return ESP_ERR_INVALID_SIZE;
    }

    lumo_sha256_ctx_t ctx;
    lumo_sha256_init(&ctx);
    uint8_t buf[512];
    size_t offset = 0;
    const size_t total = (size_t)img_len;
    while (offset < total) {
        const size_t chunk = (total - offset > sizeof(buf)) ? sizeof(buf) : (total - offset);
        const esp_err_t err = esp_partition_read(part, offset, buf, chunk);
        if (err != ESP_OK) {
            lumo_sha256_finish_bytes(&ctx, buf);
            return err;
        }
        lumo_sha256_update(&ctx, buf, chunk);
        offset += chunk;
    }
    uint8_t actual[32];
    lumo_sha256_finish_bytes(&ctx, actual);
    uint8_t diff = 0;
    for (size_t i = 0; i < sizeof(actual); i++) {
        diff |= (uint8_t)(actual[i] ^ expected[i]);
    }
    if (diff != 0U) {
        ESP_LOGE(TAG, "OTA SHA-256 mismatch — aborting flash commit");
        return ESP_ERR_INVALID_CRC;
    }
    return ESP_OK;
}

void lumo_ota_reject_failed_boot(void)
{
    const esp_partition_t *running = esp_ota_get_running_partition();
    esp_ota_img_states_t state;
    if (running && esp_ota_get_state_partition(running, &state) == ESP_OK && state == ESP_OTA_IMG_PENDING_VERIFY) {
        esp_err_t err = esp_ota_mark_app_invalid_rollback_and_reboot();
        ESP_LOGE(TAG, "Unable to roll back unhealthy OTA image: %s", esp_err_to_name(err));
    }
}

bool lumo_ota_boot_check(void)
{
    bool pending = false;
    const esp_partition_t *running = esp_ota_get_running_partition();
    esp_ota_img_states_t st;
    if (running && esp_ota_get_state_partition(running, &st) == ESP_OK) {
        pending = (st == ESP_OTA_IMG_PENDING_VERIFY);
    }
    lumo_ota_health_init(&s_health, pending, now_ms(), LUMO_OTA_VERIFY_WINDOW_MS);
    ESP_LOGI(TAG, "Boot partition=%s pending_verify=%d fw=%s",
             running ? running->label : "?", (int)pending, LUMO_FW_VERSION_STRING);
    return pending;
}

void lumo_ota_tick_health(bool storage_ok, bool hw_ok, bool ble_ok, bool net_ok)
{
    lumo_ota_decision_t d = lumo_ota_health_evaluate(&s_health, storage_ok, hw_ok, ble_ok, net_ok, now_ms());
    if (d == LUMO_OTA_CONFIRM_VALID) {
        if (esp_ota_mark_app_valid_cancel_rollback() == ESP_OK) {
            lumo_ota_health_mark_confirmed(&s_health);
            ESP_LOGI(TAG, "New firmware healthy -> mark valid (rollback cancelled)");
        } else {
            ESP_LOGW(TAG, "esp_ota_mark_app_valid_cancel_rollback retry pending");
        }
    } else if (d == LUMO_OTA_ROLLBACK) {
        ESP_LOGE(TAG, "New firmware unhealthy -> rollback to previous slot");
        (void)esp_ota_mark_app_invalid_rollback_and_reboot();
    }
}

esp_err_t lumo_ota_perform_https_update(const lumo_hub_config_t *cfg,
                                        const lumo_ota_request_t *req,
                                        bool hub_is_idle)
{
    if (!lumo_ota_validate_request(req, LUMO_FW_VERSION_STRING, LUMO_STRICT_TLS_ENABLED, hub_is_idle) ||
        !lumo_ota_url_host_allowed(req->url, cfg ? cfg->backend_base_url : NULL)) {
        ESP_LOGW(TAG, "OTA request rejected by policy/host pinning");
        return ESP_ERR_INVALID_ARG;
    }

    esp_http_client_config_t http_cfg = {
        .url = req->url,
        .timeout_ms = 30000,
        .crt_bundle_attach = esp_crt_bundle_attach,
        .disable_auto_redirect = true,
        .keep_alive_enable = true,
    };
    esp_https_ota_config_t ota_cfg = {.http_config = &http_cfg};
    esp_https_ota_handle_t handle = NULL;
    esp_err_t err = esp_https_ota_begin(&ota_cfg, &handle);
    if (err != ESP_OK) return err;

    esp_app_desc_t desc;
    err = esp_https_ota_get_img_desc(handle, &desc);
    if (err != ESP_OK ||
        strcmp(desc.version, req->target_version) != 0 ||
        !lumo_semver_is_newer(LUMO_FW_VERSION_STRING, desc.version)) {
        ESP_LOGW(TAG, "Image version %s rejected (expected %s > %s)",
                 err == ESP_OK ? desc.version : "?", req->target_version, LUMO_FW_VERSION_STRING);
        (void)esp_https_ota_abort(handle);
        return ESP_ERR_INVALID_VERSION;
    }

    while ((err = esp_https_ota_perform(handle)) == ESP_ERR_HTTPS_OTA_IN_PROGRESS) {
        vTaskDelay(pdMS_TO_TICKS(1));
    }
    if (err != ESP_OK || !esp_https_ota_is_complete_data_received(handle)) {
        (void)esp_https_ota_abort(handle);
        return err != ESP_OK ? err : ESP_FAIL;
    }
    err = verify_staging_sha256(handle, req->expected_sha256);
    if (err != ESP_OK) {
        (void)esp_https_ota_abort(handle);
        return err;
    }
    err = esp_https_ota_finish(handle);
    if (err == ESP_OK) {
        ESP_LOGI(TAG, "OTA written to next slot; rebooting (rollback armed)");
        esp_restart();
    }
    return err;
}
