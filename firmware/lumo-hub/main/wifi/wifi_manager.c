#include <stdio.h>
#include <string.h>
#include <stdbool.h>
#include <stdlib.h>

#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/semphr.h"
#include "freertos/task.h"

#include "nvs.h"
#include "nvs_flash.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_netif.h"
#include "esp_random.h"
#include "mbedtls/platform_util.h"
#include "sdkconfig.h"
#include "esp_system.h"

#include "wifi_manager.h"
#include "device_control/device_control.h"
#include "web_portal.h"

static const char *TAG = "WIFI_MGR";

#define WIFI_CONNECTED_BIT BIT0
#define WIFI_FAIL_BIT      BIT1

/* ── Exponential backoff ────────────────────────────────────────
 * After exhausting s_max_retry fast retries, we schedule a background
 * reconnect timer with exponential back-off (10 s → 20 s → 40 s …
 * cap at WIFI_BACKOFF_CAP_S).  The timer re-triggers esp_wifi_connect()
 * until the device is back online.  IP_EVENT_STA_LOST_IP also triggers
 * a reconnect so transient DHCP renewals don't break the uplink. */
#define WIFI_BACKOFF_BASE_S   10
#define WIFI_BACKOFF_CAP_S    300
#define WIFI_BACKOFF_MAX_JITTER_MS 3000

static EventGroupHandle_t s_wifi_event_group;
static SemaphoreHandle_t  s_wifi_mutex       = NULL;
static int                s_fast_retry_num   = 0;
static int                s_fast_max_retry   = 5;
static int64_t            s_backoff_s        = WIFI_BACKOFF_BASE_S;
static bool              s_backoff_scheduled = false;
static bool              s_have_credentials  = false;
static volatile bool     s_ble_prov_active   = false;
static char              s_saved_ssid[33]   = {0};
static char              s_saved_pass[65]   = {0};

static void wifi_lock(void)
{
    if (s_wifi_mutex) xSemaphoreTakeRecursive(s_wifi_mutex, portMAX_DELAY);
}

static void wifi_unlock(void)
{
    if (s_wifi_mutex) xSemaphoreGiveRecursive(s_wifi_mutex);
}

/* Forward declarations */
static void schedule_reconnect(int64_t delay_ms);

/* ── Timer handle — allocated once and reused ─────────────────── */
static esp_timer_handle_t s_reconnect_timer;

/* ── Background reconnect task ────────────────────────────────── */
static void reconnect_task(void *arg)
{
    (void)arg;
    ESP_LOGI(TAG, "Background reconnect attempt");
    wifi_lock();
    s_backoff_scheduled = false;
    wifi_unlock();
    esp_wifi_connect();
    vTaskDelete(NULL);
}

static int64_t backoff_duration_ms(void)
{
    int64_t jitter = (int64_t)(esp_random() % WIFI_BACKOFF_MAX_JITTER_MS);
    wifi_lock();
    int64_t delay  = (s_backoff_s * 1000) + jitter;
    if (s_backoff_s < WIFI_BACKOFF_CAP_S)
        s_backoff_s *= 2;
    if (s_backoff_s > WIFI_BACKOFF_CAP_S)
        s_backoff_s = WIFI_BACKOFF_CAP_S;
    wifi_unlock();
    return delay;
}

static void reconnect_timer_cb(void *arg)
{
    (void)arg;
    BaseType_t ret = xTaskCreate(&reconnect_task, "wifi_reconnect",
                                 4096, NULL, 3, NULL);
    if (ret != pdPASS)
    {
        wifi_lock();
        s_backoff_scheduled = false;
        wifi_unlock();
        ESP_LOGE(TAG, "Failed to spawn reconnect task");
    }
}

static void schedule_reconnect(int64_t delay_ms)
{
    wifi_lock();
    if (s_backoff_scheduled || s_reconnect_timer == NULL) {
        wifi_unlock();
        return; // already pending
    }
    int64_t backoff = backoff_duration_ms();
    if (delay_ms >= 0 && delay_ms < backoff)
        backoff = delay_ms;

    ESP_LOGI(TAG, "Scheduling reconnect in %lld ms (backoff now %lld s)",
             backoff, s_backoff_s);

    s_backoff_scheduled = true;
    wifi_unlock();
    esp_err_t err = esp_timer_start_once(s_reconnect_timer, (uint64_t)backoff * 1000ULL);
    if (err != ESP_OK)
    {
        wifi_lock();
        s_backoff_scheduled = false;
        wifi_unlock();
        ESP_LOGE(TAG, "Failed to start reconnect timer: %s", esp_err_to_name(err));
    }
}

static esp_timer_handle_t make_reconnect_timer(void)
{
    const esp_timer_create_args_t args = {
        .callback = &reconnect_timer_cb,
        .arg      = NULL,
        .name     = "wifi_reconnect",
        .skip_unhandled_events = true,
    };
    esp_timer_handle_t h;
    ESP_ERROR_CHECK(esp_timer_create(&args, &h));
    return h;
}

static void disarm_backoff(void)
{
    if (s_reconnect_timer != NULL)
        (void)esp_timer_stop(s_reconnect_timer);
    wifi_lock();
    s_backoff_s        = WIFI_BACKOFF_BASE_S;
    s_backoff_scheduled = false;
    s_fast_retry_num   = 0;
    wifi_unlock();
}

static void wifi_event_handler(void *arg,
                                         esp_event_base_t event_base,
                                         int32_t event_id,
                                         void *event_data)
{
    (void)arg;

    if (event_base == WIFI_EVENT && event_id == WIFI_EVENT_STA_START)
    {
        wifi_lock();
        const bool have_creds = s_have_credentials;
        wifi_unlock();
        if (have_creds && !s_ble_prov_active)
        {
            esp_wifi_connect();
        }
    }
    else if (event_base == WIFI_EVENT && event_id == WIFI_EVENT_STA_DISCONNECTED)
    {
        device_control_log('W', "WIFI", "WiFi disconnected");
        xEventGroupClearBits(s_wifi_event_group, WIFI_CONNECTED_BIT);

        if (s_ble_prov_active)
        {
            return;
        }

        if (web_portal_is_active())
        {
            ESP_LOGD(TAG, "STA disconnected while AP portal active; keeping portal");
        }
        else
        {
            web_portal_stop();
        }

        wifi_lock();
        const bool have_creds = s_have_credentials;
        if (!have_creds) {
            wifi_unlock();
            ESP_LOGW(TAG, "No WiFi credentials stored — not reconnecting");
            device_control_log('W', "WIFI", "WiFi has no saved configuration");
            return;
        }
        if (s_fast_retry_num < s_fast_max_retry) {
            if (web_portal_is_active()) {
                wifi_unlock();
                ESP_LOGD(TAG, "Fast retry paused while captive portal is active");
                return;
            }
            int retry_n = ++s_fast_retry_num;
            wifi_unlock();
            esp_wifi_connect();
            ESP_LOGW(TAG, "Fast retry %d/%d", retry_n, s_fast_max_retry);
        } else {
            const bool need_sched = !s_backoff_scheduled;
            wifi_unlock();
            if (need_sched) {
                if (web_portal_is_active()) {
                    ESP_LOGD(TAG, "Backoff paused while captive portal is active");
                    return;
                }
                ESP_LOGW(TAG, "Fast retries exhausted; entering backoff mode");
                schedule_reconnect(-1);
            }
        }
    }
}

static void ip_event_handler(void *arg,
                                       esp_event_base_t event_base,
                                       int32_t event_id,
                                       void *event_data)
{
    (void)arg;

    if (event_base == IP_EVENT && event_id == IP_EVENT_STA_GOT_IP)
    {
        ip_event_got_ip_t *event = (ip_event_got_ip_t *)event_data;
        ESP_LOGI(TAG, "Got IP: " IPSTR, IP2STR(&event->ip_info.ip));
        device_control_log('I', "WIFI", "WiFi connected and received an IP address");

        /* Successful connection — reset backoff state */
        disarm_backoff();

        xEventGroupSetBits(s_wifi_event_group, WIFI_CONNECTED_BIT);

        /* Stop captive portal and drop SoftAP if running APSTA */
        web_portal_stop();
        wifi_mode_t cur_mode = WIFI_MODE_NULL;
        if (esp_wifi_get_mode(&cur_mode) == ESP_OK && cur_mode == WIFI_MODE_APSTA)
        {
            (void)esp_wifi_set_mode(WIFI_MODE_STA);
        }
    }
    else if (event_base == IP_EVENT && event_id == IP_EVENT_STA_LOST_IP)
    {
        ESP_LOGW(TAG, "Lost IP — attempting reconnect");
        device_control_log('W', "WIFI", "WiFi lost IP; attempting reconnect");
        xEventGroupClearBits(s_wifi_event_group, WIFI_CONNECTED_BIT);

        /* Reset backoff so the next reconnect is fast */
        disarm_backoff();
        esp_wifi_connect();
    }
}

static void wifi_init_common(void)
{
    static bool initialized = false;
    if (initialized)
        return;

    s_wifi_mutex = xSemaphoreCreateRecursiveMutex();
    s_reconnect_timer = make_reconnect_timer();

    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());

    s_wifi_event_group = xEventGroupCreate();

    esp_netif_create_default_wifi_sta();
    esp_netif_create_default_wifi_ap();

    wifi_init_config_t cfg = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&cfg));

    ESP_ERROR_CHECK(esp_event_handler_register(WIFI_EVENT, ESP_EVENT_ANY_ID,
                                              &wifi_event_handler, NULL));
    ESP_ERROR_CHECK(esp_event_handler_register(IP_EVENT, IP_EVENT_STA_GOT_IP,
                                              &ip_event_handler, NULL));
    ESP_ERROR_CHECK(esp_event_handler_register(IP_EVENT, IP_EVENT_STA_LOST_IP,
                                              &ip_event_handler, NULL));

    initialized = true;
}

bool wifi_save_credentials(const char *ssid, const char *pass)
{
    nvs_handle_t nvs;
    esp_err_t err = nvs_open("wifi_cfg", NVS_READWRITE, &nvs);
    if (err != ESP_OK)
        return false;

    err = nvs_set_str(nvs, "ssid", ssid);
    if (err == ESP_OK) err = nvs_set_str(nvs, "pass", pass);
    if (err == ESP_OK) err = nvs_commit(nvs);
    nvs_close(nvs);

    return err == ESP_OK;
}

bool wifi_load_credentials(char *ssid, int ssid_len, char *pass, int pass_len)
{
    nvs_handle_t nvs;
    size_t ssid_size = ssid_len;
    size_t pass_size = pass_len;

    esp_err_t err = nvs_open("wifi_cfg", NVS_READONLY, &nvs);
    if (err != ESP_OK)
        return false;

    err = nvs_get_str(nvs, "ssid", ssid, &ssid_size);
    if (err != ESP_OK)
    {
        nvs_close(nvs);
        return false;
    }

    err = nvs_get_str(nvs, "pass", pass, &pass_size);
    nvs_close(nvs);

    return err == ESP_OK;
}

/* Wipe stored credentials so the captive portal comes up clean.
 * Called from lumo_runtime when the button is held >= 5 s. */
void wifi_factory_reset(void)
{
    nvs_handle_t nvs;
    if (nvs_open("wifi_cfg", NVS_READWRITE, &nvs) == ESP_OK)
    {
        nvs_erase_all(nvs);
        nvs_commit(nvs);
        nvs_close(nvs);
        ESP_LOGW(TAG, "FACTORY RESET: wifi_cfg namespace erased");
    }
    else
    {
        ESP_LOGE(TAG, "FACTORY RESET: cannot open wifi_cfg");
    }
}

bool wifi_has_saved_credentials(void)
{
    wifi_init_common();
    char ssid[33] = {0}, password[65] = {0};
    bool ok = wifi_load_credentials(ssid, sizeof(ssid), password, sizeof(password)) && ssid[0] != '\0';
    mbedtls_platform_zeroize(password, sizeof(password));
    if (ok) return true;
    wifi_config_t previous = {0};
    ok = esp_wifi_get_config(WIFI_IF_STA, &previous) == ESP_OK && previous.sta.ssid[0] != '\0';
    mbedtls_platform_zeroize(&previous, sizeof(previous));
    return ok;
}

bool wifi_try_connect_saved(int timeout_ms)
{
    wifi_init_common();
    char local_ssid[33] = {0};
    char local_pass[65] = {0};
    if (!wifi_load_credentials(local_ssid, sizeof(local_ssid),
                              local_pass, sizeof(local_pass)))
    {
        /* Earlier firmware may have saved station credentials in ESP-IDF's
         * own WiFi NVS namespace instead of wifi_cfg. Reuse that configuration
         * without printing or replacing the saved password. */
        wifi_config_t previous = {0};
        if (esp_wifi_get_config(WIFI_IF_STA, &previous) != ESP_OK ||
            previous.sta.ssid[0] == '\0')
        {
            ESP_LOGW(TAG, "No saved WiFi credentials");
            wifi_lock();
            s_have_credentials = false;
            wifi_unlock();
            mbedtls_platform_zeroize(&previous, sizeof(previous));
            return false;
        }
        memcpy(local_ssid, previous.sta.ssid, sizeof(previous.sta.ssid));
        local_ssid[sizeof(local_ssid) - 1] = '\0';
        memcpy(local_pass, previous.sta.password, sizeof(previous.sta.password));
        local_pass[sizeof(local_pass) - 1] = '\0';
        mbedtls_platform_zeroize(&previous, sizeof(previous));
        ESP_LOGI(TAG, "Reusing the existing ESP-IDF station WiFi configuration");
    }

    ESP_LOGI(TAG, "Trying saved WiFi SSID: '%s' (len=%u)", local_ssid, (unsigned)strlen(local_ssid));
    ESP_LOGI(TAG, "  PASS length = %u", (unsigned)strlen(local_pass));

    wifi_lock();
    snprintf(s_saved_ssid, sizeof(s_saved_ssid), "%s", local_ssid);
    snprintf(s_saved_pass, sizeof(s_saved_pass), "%s", local_pass);
    s_have_credentials = true;
    wifi_unlock();

    wifi_config_t wifi_config = {0};
    size_t slen = strlen(local_ssid);
    if (slen > sizeof(wifi_config.sta.ssid)) slen = sizeof(wifi_config.sta.ssid);
    memcpy(wifi_config.sta.ssid, local_ssid, slen);
    size_t plen = strlen(local_pass);
    if (plen >= sizeof(wifi_config.sta.password)) plen = sizeof(wifi_config.sta.password) - 1U;
    memcpy(wifi_config.sta.password, local_pass, plen);

    wifi_config.sta.threshold.authmode = (local_pass[0] == '\0') ? WIFI_AUTH_OPEN : WIFI_AUTH_WPA2_PSK;
    wifi_config.sta.pmf_cfg.capable    = true;
    wifi_config.sta.pmf_cfg.required   = false;
    mbedtls_platform_zeroize(local_pass, sizeof(local_pass));

    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &wifi_config));
    mbedtls_platform_zeroize(&wifi_config, sizeof(wifi_config));
    ESP_ERROR_CHECK(esp_wifi_start());

    EventBits_t bits = xEventGroupWaitBits(
        s_wifi_event_group,
        WIFI_CONNECTED_BIT | WIFI_FAIL_BIT,
        pdFALSE,
        pdFALSE,
        pdMS_TO_TICKS(timeout_ms));

    if (bits & WIFI_CONNECTED_BIT)
    {
        ESP_LOGI(TAG, "Connected to saved WiFi");
        return true;
    }

    ESP_LOGW(TAG, "Cannot connect saved WiFi within %d ms", timeout_ms);
    return false;
}

static bool resolve_softap_pass(char *out, size_t out_sz)
{
    nvs_handle_t nvs;
    if (nvs_open("lumo_sec", NVS_READONLY, &nvs) == ESP_OK)
    {
        size_t sz = out_sz;
        esp_err_t err = nvs_get_str(nvs, "claim_pin", out, &sz);
        nvs_close(nvs);
        if (err == ESP_OK && strlen(out) == 8U)
            return true;
    }
    if (strlen(CONFIG_LUMO_CLAIM_PIN) != 8U) return false;
    snprintf(out, out_sz, "%s", CONFIG_LUMO_CLAIM_PIN);
    return true;
}

void wifi_start_config_portal(void)
{
    wifi_init_common();

    uint8_t mac[6] = {0};
    char ap_ssid[32] = "LUMO-SETUP-0000";
    if (esp_read_mac(mac, ESP_MAC_WIFI_SOFTAP) == ESP_OK)
    {
        snprintf(ap_ssid, sizeof(ap_ssid), "LUMO-SETUP-%02X%02X", mac[4], mac[5]);
    }

    char ap_pass[16] = {0};
    if (!resolve_softap_pass(ap_pass, sizeof(ap_pass))) {
        ESP_LOGE(TAG, "Cannot open configuration portal without a provisioned claim PIN");
        return;
    }

    wifi_config_t ap_config = {
        .ap = {
            .channel         = 1,
            .max_connection  = 4,
            .authmode        = WIFI_AUTH_WPA2_PSK,
        },
    };
    size_t ssid_len = strlen(ap_ssid);
    memcpy(ap_config.ap.ssid, ap_ssid, ssid_len);
    ap_config.ap.ssid_len = (uint8_t)ssid_len;
    size_t ap_plen = strlen(ap_pass);
    if (ap_plen >= sizeof(ap_config.ap.password)) ap_plen = sizeof(ap_config.ap.password) - 1U;
    memcpy(ap_config.ap.password, ap_pass, ap_plen);
    mbedtls_platform_zeroize(ap_pass, sizeof(ap_pass));

    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_APSTA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_AP, &ap_config));
    mbedtls_platform_zeroize(&ap_config, sizeof(ap_config));
    ESP_ERROR_CHECK(esp_wifi_start());

    ESP_LOGI(TAG, "Config portal started");
    ESP_LOGI(TAG, "AP SSID: %s", ap_ssid);

    ESP_LOGI(TAG, "AP IP: 192.168.4.1");

    web_portal_start();
}

bool wifi_connect_new_credentials(const char *ssid, const char *pass)
{
    if (ssid == NULL || ssid[0] == '\0' || strlen(ssid) > 32U)
        return false;
    const char *safe_pass = (pass != NULL) ? pass : "";
    size_t pass_len = strlen(safe_pass);
    if (pass_len > 0U && (pass_len < 8U || pass_len > 63U))
    {
        ESP_LOGW(TAG, "Rejected invalid WPA2 password length: %u", (unsigned)pass_len);
        return false;
    }

    wifi_config_t wifi_config = {0};
    size_t slen = strlen(ssid);
    if (slen > sizeof(wifi_config.sta.ssid)) slen = sizeof(wifi_config.sta.ssid);
    memcpy(wifi_config.sta.ssid, ssid, slen);
    size_t plen = pass_len;
    if (plen >= sizeof(wifi_config.sta.password)) plen = sizeof(wifi_config.sta.password) - 1U;
    memcpy(wifi_config.sta.password, safe_pass, plen);

    wifi_config.sta.threshold.authmode = (pass_len == 0U) ? WIFI_AUTH_OPEN : WIFI_AUTH_WPA2_PSK;
    wifi_config.sta.pmf_cfg.capable    = true;
    wifi_config.sta.pmf_cfg.required   = false;

    esp_err_t cfg_err = esp_wifi_set_config(WIFI_IF_STA, &wifi_config);
    mbedtls_platform_zeroize(&wifi_config, sizeof(wifi_config));
    if (cfg_err != ESP_OK)
    {
        ESP_LOGE(TAG, "esp_wifi_set_config failed: %s", esp_err_to_name(cfg_err));
        return false;
    }

    ESP_LOGI(TAG, "Saving new WiFi credentials: %s", ssid);
    wifi_save_credentials(ssid, safe_pass);
    wifi_lock();
    strncpy(s_saved_ssid, ssid, sizeof(s_saved_ssid) - 1);
    s_saved_ssid[sizeof(s_saved_ssid) - 1] = '\0';
    strncpy(s_saved_pass, safe_pass, sizeof(s_saved_pass) - 1);
    s_saved_pass[sizeof(s_saved_pass) - 1] = '\0';
    s_have_credentials = true;
    wifi_unlock();

    /* Reset backoff so the next reconnect is fast */
    disarm_backoff();
    esp_wifi_connect();
    return true;
}

bool wifi_is_connected(void)
{
    if (s_wifi_event_group == NULL)
    {
        return false;
    }

    EventBits_t bits = xEventGroupGetBits(s_wifi_event_group);
    return (bits & WIFI_CONNECTED_BIT) != 0;
}

void wifi_manager_ensure_init(void)
{
    wifi_init_common();
}

void wifi_manager_set_ble_prov_active(bool active)
{
    s_ble_prov_active = active;
    if (active)
    {
        disarm_backoff();
    }
}

bool wifi_manager_sync_provisioned_credentials(const char *ssid, const char *pass)
{
    if (ssid == NULL || ssid[0] == '\0')
    {
        return false;
    }
    const char *safe_pass = (pass != NULL) ? pass : "";
    bool saved = wifi_save_credentials(ssid, safe_pass);
    wifi_lock();
    strncpy(s_saved_ssid, ssid, sizeof(s_saved_ssid) - 1);
    s_saved_ssid[sizeof(s_saved_ssid) - 1] = '\0';
    strncpy(s_saved_pass, safe_pass, sizeof(s_saved_pass) - 1);
    s_saved_pass[sizeof(s_saved_pass) - 1] = '\0';
    s_have_credentials = true;
    wifi_unlock();
    disarm_backoff();
    return saved;
}

/* Compare two SSIDs against saved credentials in NVS. */
static bool ssid_already_saved(const char *ssid)
{
    char saved_ssid[33] = {0};
    char saved_pass[65] = {0};
    const bool ok = wifi_load_credentials(saved_ssid, sizeof(saved_ssid),
                                          saved_pass, sizeof(saved_pass));
    mbedtls_platform_zeroize(saved_pass, sizeof(saved_pass));
    if (!ok)
    {
        return false;
    }
    return strcmp(saved_ssid, ssid) == 0;
}

int wifi_scan_networks(wifi_network_info_t *out, int max)
{
    if (out == NULL || max <= 0)
    {
        return 0;
    }

    wifi_init_common();

    /* Ensure STA interface is up before scan. */
    wifi_mode_t mode;
    if (esp_wifi_get_mode(&mode) != ESP_OK ||
        (mode != WIFI_MODE_STA && mode != WIFI_MODE_APSTA))
    {
        if (esp_wifi_set_mode(WIFI_MODE_STA) != ESP_OK || esp_wifi_start() != ESP_OK)
        {
            return 0;
        }
    }

    wifi_scan_config_t scan_config = {
        .ssid       = NULL,
        .bssid      = NULL,
        .channel    = 0,
        .show_hidden = false,
        .scan_type  = WIFI_SCAN_TYPE_ACTIVE,
        .scan_time.active.min = 100,
        .scan_time.active.max = 300,
    };

    esp_err_t err = esp_wifi_scan_start(&scan_config, true);
    if (err != ESP_OK)
    {
        ESP_LOGE(TAG, "wifi_scan_start failed: %s", esp_err_to_name(err));
        return 0;
    }

    uint16_t ap_count = 0;
    if (esp_wifi_scan_get_ap_num(&ap_count) != ESP_OK || ap_count == 0)
    {
        return 0;
    }

    uint16_t actual = (ap_count > (uint16_t)max) ? (uint16_t)max : ap_count;
    wifi_ap_record_t *ap_records = calloc(actual, sizeof(wifi_ap_record_t));
    if (ap_records == NULL)
    {
        ESP_LOGE(TAG, "Cannot allocate AP records");
        return 0;
    }

    uint16_t filled = actual;
    if (esp_wifi_scan_get_ap_records(&filled, ap_records) != ESP_OK)
    {
        free(ap_records);
        return 0;
    }

    int written = 0;
    for (int i = 0; i < filled && written < max; i++)
    {
        if (ap_records[i].ssid[0] == '\0')
        {
            continue; /* skip hidden networks */
        }
        wifi_network_info_t *o = &out[written];
        memset(o, 0, sizeof(*o));
        strncpy(o->ssid, (const char *)ap_records[i].ssid,
                sizeof(o->ssid) - 1);
        o->rssi    = ap_records[i].rssi;
        o->authmode = ap_records[i].authmode;
        o->saved   = ssid_already_saved(o->ssid);
        written++;
    }

    /* Sort by RSSI descending (strongest first) */
    for (int i = 0; i < written - 1; i++)
    {
        for (int j = i + 1; j < written; j++)
        {
            if (out[j].rssi > out[i].rssi)
            {
                wifi_network_info_t tmp = out[i];
                out[i] = out[j];
                out[j] = tmp;
            }
        }
    }

    free(ap_records);

    ESP_LOGI(TAG, "Scan complete: %d network(s)", written);
    return written;
}
