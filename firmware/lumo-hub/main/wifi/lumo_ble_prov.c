/**
 * @file lumo_ble_prov.c
 * @brief ESP-IDF wifi_provisioning Security 1 (Curve25519 + PoP = claim_pin) manager.
 */
#include "lumo_ble_prov.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "sdkconfig.h"
#include "driver/gpio.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/task.h"
#include "protocomm.h"
#include "protocomm_ble.h"
#include "wifi_provisioning/manager.h"
#include "wifi_provisioning/scheme_ble.h"

#include "lumo_version.h"
#include "wifi/wifi_manager.h"

#define PROV_BTN_GPIO           GPIO_NUM_42
#define PROV_FORCE_PORTAL_MS    2000ULL
#define PROV_DONE_BIT           BIT0
#define PROV_ENDED_BIT          BIT1

static const char *TAG = "BLE_PROV";

/* Dedicated BLE Provisioning GATT UUID (distinct from Band v2 UUID 12345678-...f0). */
static const uint8_t s_prov_service_uuid[16] = {
    0x20, 0xd0, 0xa8, 0x9b, 0x61, 0x45, 0x3b, 0x8f,
    0xa4, 0x41, 0x9c, 0x2c, 0x01, 0x10, 0x7e, 0x5c,
};

typedef struct {
    lumo_ble_prov_fsm_t fsm;
    EventGroupHandle_t ev_group;
    wifi_sta_config_t pending;
    portMUX_TYPE fsm_lock;
} prov_ctx_t;

static uint64_t now_ms(void) { return (uint64_t)(esp_timer_get_time() / 1000ULL); }

static lumo_prov_action_t step_provisioning(prov_ctx_t *ctx, lumo_prov_event_t event, uint64_t ts)
{
    portENTER_CRITICAL(&ctx->fsm_lock);
    const lumo_prov_action_t action = lumo_ble_prov_fsm_step(&ctx->fsm, event, ts);
    portEXIT_CRITICAL(&ctx->fsm_lock);
    return action;
}

static void apply_prov_action(prov_ctx_t *ctx, lumo_prov_action_t act)
{
    if (act == LUMO_PROV_ACT_RESET_PROV_SM) {
        ESP_LOGW(TAG, "Wi-Fi credentials rejected; resetting BLE provisioning SM for retry");
        (void)wifi_prov_mgr_reset_sm_state_on_failure();
    } else if (act == LUMO_PROV_ACT_HANDOFF_STA || act == LUMO_PROV_ACT_START_PORTAL_FALLBACK) {
        xEventGroupSetBits(ctx->ev_group, PROV_DONE_BIT);
    }
}

static esp_err_t lumo_info_ep_handler(uint32_t session_id,
                                     const uint8_t *inbuf,
                                     ssize_t inlen,
                                     uint8_t **outbuf,
                                     ssize_t *outlen,
                                     void *priv_data)
{
    (void)session_id; (void)inbuf; (void)inlen;
    const lumo_hub_config_t *cfg = (const lumo_hub_config_t *)priv_data;
    const char *serial = (cfg && cfg->serial_code[0]) ? cfg->serial_code : "LH2-UNKNOWN";

    char resp[160];
    int n = snprintf(resp, sizeof(resp),
                     "{\"serial_code\":\"%s\",\"fw\":\"%s\",\"ble_max_conn\":%d}",
                     serial, LUMO_FW_VERSION_STRING, CONFIG_BT_NIMBLE_MAX_CONNECTIONS);
    if (n <= 0 || (size_t)n >= sizeof(resp)) {
        return ESP_FAIL;
    }
    *outbuf = (uint8_t *)strdup(resp);
    if (*outbuf == NULL) return ESP_ERR_NO_MEM;
    *outlen = n;
    return ESP_OK;
}

static void prov_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    prov_ctx_t *ctx = (prov_ctx_t *)arg;
    if (ctx == NULL) return;
    lumo_prov_action_t act = LUMO_PROV_ACT_NONE;

    if (base == WIFI_PROV_EVENT) {
        switch (id) {
        case WIFI_PROV_CRED_RECV: {
            const wifi_sta_config_t *sta = (const wifi_sta_config_t *)data;
            if (sta) ctx->pending = *sta;
            act = step_provisioning(ctx, LUMO_PROV_EV_CRED_RECV, now_ms());
            break;
        }
        case WIFI_PROV_CRED_FAIL:
            act = step_provisioning(ctx, LUMO_PROV_EV_CRED_FAIL, now_ms());
            break;
        case WIFI_PROV_CRED_SUCCESS: {
            char ssid[sizeof(ctx->pending.ssid) + 1U] = {0};
            char pass[sizeof(ctx->pending.password) + 1U] = {0};
            memcpy(ssid, ctx->pending.ssid, sizeof(ctx->pending.ssid));
            memcpy(pass, ctx->pending.password, sizeof(ctx->pending.password));
            (void)wifi_manager_sync_provisioned_credentials(ssid, pass);
            memset(pass, 0, sizeof(pass));
            memset(&ctx->pending, 0, sizeof(ctx->pending));
            act = step_provisioning(ctx, LUMO_PROV_EV_CRED_SUCCESS, now_ms());
            break;
        }
        case WIFI_PROV_END:
            act = step_provisioning(ctx, LUMO_PROV_EV_PROV_END, now_ms());
            break;
        default:
            break;
        }
    } else if (base == PROTOCOMM_TRANSPORT_BLE_EVENT) {
        if (id == PROTOCOMM_TRANSPORT_BLE_CONNECTED) {
            act = step_provisioning(ctx, LUMO_PROV_EV_BLE_CONNECTED, now_ms());
        }
    } else if (base == PROTOCOMM_SECURITY_SESSION_EVENT) {
        if (id == PROTOCOMM_SECURITY_SESSION_SETUP_OK) {
            ESP_LOGI(TAG, "BLE Sec1 Curve25519 + PoP verified");
            act = step_provisioning(ctx, LUMO_PROV_EV_SEC1_AUTH_OK, now_ms());
        } else if (id == PROTOCOMM_SECURITY_SESSION_CREDENTIALS_MISMATCH ||
                   id == PROTOCOMM_SECURITY_SESSION_INVALID_SECURITY_PARAMS) {
            ESP_LOGW(TAG, "BLE Sec1 PoP authentication failed (event=%ld)", (long)id);
            act = step_provisioning(ctx, LUMO_PROV_EV_SEC1_AUTH_FAIL, now_ms());
        }
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        act = step_provisioning(ctx, LUMO_PROV_EV_STA_GOT_IP, now_ms());
    }
    apply_prov_action(ctx, act);
    if (base == WIFI_PROV_EVENT && id == WIFI_PROV_END) xEventGroupSetBits(ctx->ev_group, PROV_ENDED_BIT);
}

lumo_prov_state_t lumo_ble_prov_run(const lumo_hub_config_t *cfg, uint32_t timeout_ms)
{
    uint32_t eff_timeout = (timeout_ms > 0U) ? timeout_ms : LUMO_PROV_DEFAULT_TIMEOUT_MS;
    prov_ctx_t ctx = {.fsm_lock = portMUX_INITIALIZER_UNLOCKED};
    lumo_ble_prov_fsm_init(&ctx.fsm, eff_timeout);

    bool enabled = false;
#if CONFIG_LUMO_BLE_PROV_ENABLED
    enabled = true;
#endif
    const char *pop = (cfg && cfg->has_claim_pin) ? cfg->claim_pin : NULL;
    if (lumo_ble_prov_fsm_start(&ctx.fsm, enabled, pop, now_ms()) ==
        LUMO_PROV_ACT_START_PORTAL_FALLBACK) {
        ESP_LOGW(TAG, "BLE Sec1 skipped (enabled=%d valid_pop=%d) -> Captive Portal",
                 (int)enabled, (int)lumo_ble_prov_validate_pop(pop));
        return LUMO_PROV_STATE_PORTAL_FALLBACK;
    }

    wifi_manager_ensure_init();
    ctx.ev_group = xEventGroupCreate();
    if (ctx.ev_group == NULL) {
        return LUMO_PROV_STATE_PORTAL_FALLBACK;
    }
    wifi_manager_set_ble_prov_active(true);

    esp_event_handler_instance_t inst_prov = NULL, inst_ble = NULL, inst_sec = NULL, inst_ip = NULL;
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        WIFI_PROV_EVENT, ESP_EVENT_ANY_ID, prov_event_handler, &ctx, &inst_prov));
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        PROTOCOMM_TRANSPORT_BLE_EVENT, ESP_EVENT_ANY_ID, prov_event_handler, &ctx, &inst_ble));
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        PROTOCOMM_SECURITY_SESSION_EVENT, ESP_EVENT_ANY_ID, prov_event_handler, &ctx, &inst_sec));
    ESP_ERROR_CHECK(esp_event_handler_instance_register(
        IP_EVENT, IP_EVENT_STA_GOT_IP, prov_event_handler, &ctx, &inst_ip));

    wifi_prov_mgr_config_t pcfg = {
        .scheme = wifi_prov_scheme_ble,
        /* CRITICAL: keep BT/NimBLE controller memory alive for Band v2 Central afterward. */
        .scheme_event_handler = WIFI_PROV_EVENT_HANDLER_NONE,
    };
    if (wifi_prov_mgr_init(pcfg) != ESP_OK) {
        goto cleanup_fail;
    }

    uint8_t svc_uuid[16];
    memcpy(svc_uuid, s_prov_service_uuid, sizeof(svc_uuid));
    (void)wifi_prov_scheme_ble_set_service_uuid(svc_uuid);

    uint8_t bt_mac[6] = {0};
    char service_name[16];
    (void)esp_read_mac(bt_mac, ESP_MAC_BT);
    lumo_ble_prov_format_service_name(bt_mac, service_name);

    (void)wifi_prov_mgr_endpoint_create("lumo-info");
    if (wifi_prov_mgr_start_provisioning(
            WIFI_PROV_SECURITY_1, (const void *)pop, service_name, NULL) != ESP_OK) {
        wifi_prov_mgr_deinit();
        goto cleanup_fail;
    }
    (void)wifi_prov_mgr_endpoint_register("lumo-info", lumo_info_ep_handler, (void *)cfg);

    ESP_LOGI(TAG, "BLE Provisioning Sec1 active: name=%s (hold GPIO42 >=2s for Portal)", service_name);
    uint64_t btn_down_ms = 0;
    while ((xEventGroupWaitBits(ctx.ev_group, PROV_DONE_BIT, pdFALSE, pdFALSE, pdMS_TO_TICKS(100)) &
            PROV_DONE_BIT) == 0) {
        uint64_t t = now_ms();
        lumo_prov_action_t act = step_provisioning(&ctx, LUMO_PROV_EV_TICK, t);
        if (gpio_get_level(PROV_BTN_GPIO) == 0) {
            if (btn_down_ms == 0) btn_down_ms = t;
            else if ((t - btn_down_ms) >= PROV_FORCE_PORTAL_MS) {
                ESP_LOGW(TAG, "GPIO42 held >=2s -> switching to Captive Portal fallback");
                act = step_provisioning(&ctx, LUMO_PROV_EV_FORCE_PORTAL, t);
            }
        } else {
            btn_down_ms = 0;
        }
        apply_prov_action(&ctx, act);
    }

    if (!(xEventGroupGetBits(ctx.ev_group) & PROV_ENDED_BIT)) {
        (void)wifi_prov_mgr_stop_provisioning();
        (void)xEventGroupWaitBits(ctx.ev_group, PROV_ENDED_BIT, pdFALSE, pdTRUE, pdMS_TO_TICKS(3000));
    }
    memset(&ctx.pending, 0, sizeof(ctx.pending));
    wifi_prov_mgr_deinit();
    goto cleanup_done;

cleanup_fail:
    ctx.fsm.state = LUMO_PROV_STATE_PORTAL_FALLBACK;

cleanup_done:
    (void)esp_event_handler_instance_unregister(WIFI_PROV_EVENT, ESP_EVENT_ANY_ID, inst_prov);
    (void)esp_event_handler_instance_unregister(PROTOCOMM_TRANSPORT_BLE_EVENT, ESP_EVENT_ANY_ID, inst_ble);
    (void)esp_event_handler_instance_unregister(PROTOCOMM_SECURITY_SESSION_EVENT, ESP_EVENT_ANY_ID, inst_sec);
    (void)esp_event_handler_instance_unregister(IP_EVENT, IP_EVENT_STA_GOT_IP, inst_ip);
    wifi_manager_set_ble_prov_active(false);
    vEventGroupDelete(ctx.ev_group);

    ESP_LOGI(TAG, "BLE Provisioning finished -> state=%s", lumo_prov_state_str(ctx.fsm.state));
    return ctx.fsm.state;
}
