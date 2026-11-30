#include "lumo_time.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/time.h>
#include <time.h>

#include "sdkconfig.h"
#include "cJSON.h"
#include "esp_crt_bundle.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_netif_sntp.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include "net/lumo_lte_pppos.h"
#include "net/lumo_uplink.h"

static const char *TAG = "LUMO_TIME";
#define MIN_VALID_UNIX_TS 1704067200LL /* 2024-01-01T00:00:00Z */

void lumo_time_init(void)
{
    setenv("TZ", "ICT-7", 1);
    tzset();

    esp_sntp_config_t config = {
        .start = true,
        .server_from_dhcp = false,
        .renew_servers_after_new_IP = false,
        .index_of_first_server = 0,
        .num_of_servers = 2,
        .servers = {"time.google.com", "pool.ntp.org"},
        .smooth_sync = true,
        .ip_event_to_renew = IP_EVENT_STA_GOT_IP,
    };
    esp_netif_sntp_deinit();
    esp_netif_sntp_init(&config);
    ESP_LOGI(TAG, "SNTP started (TZ=ICT-7, servers=time.google.com, pool.ntp.org)");
}

bool lumo_time_is_synced(void)
{
    return (int64_t)time(NULL) >= MIN_VALID_UNIX_TS;
}

int64_t lumo_time_now_unix(void)
{
    int64_t now = (int64_t)time(NULL);
    return (now >= MIN_VALID_UNIX_TS) ? now : 0;
}

bool lumo_time_local_hhmm(uint16_t *out_min, uint32_t *out_yyyymmdd)
{
    if (!lumo_time_is_synced()) return false;
    time_t now = time(NULL);
    struct tm tm_local = {0};
    localtime_r(&now, &tm_local);
    if (out_min) *out_min = (uint16_t)(tm_local.tm_hour * 60 + tm_local.tm_min);
    if (out_yyyymmdd) {
        *out_yyyymmdd = (uint32_t)((tm_local.tm_year + 1900) * 10000 +
                                   (tm_local.tm_mon + 1) * 100 +
                                   tm_local.tm_mday);
    }
    return true;
}

bool lumo_time_sync_http_fallback(const char *backend_base_url)
{
    if (!lumo_uplink_is_online() || !lumo_net_url_is_allowed(backend_base_url, LUMO_STRICT_TLS_ENABLED)) {
        return false;
    }

    char url[224];
    size_t blen = strlen(backend_base_url);
    while (blen > 0 && backend_base_url[blen - 1] == '/') blen--;
    snprintf(url, sizeof(url), "%.*s/api/v2/time", (int)blen, backend_base_url);

    /* Bypass cert validity failure during cold boot before RTC is set when probing /api/v2/time. */
    esp_http_client_config_t cfg = {
        .url = url,
        .method = HTTP_METHOD_GET,
        .timeout_ms = 5000,
        .crt_bundle_attach = (strncmp(url, "https://", 8) == 0) ? esp_crt_bundle_attach : NULL,
        .skip_cert_common_name_check = false,
        .user_agent = "ESP32/LUMO-Hub-v2",
    };
    esp_http_client_handle_t client = esp_http_client_init(&cfg);
    if (client == NULL) return false;

    esp_http_client_set_header(client, "Accept", "application/json");
    if (esp_http_client_open(client, 0) != ESP_OK || esp_http_client_fetch_headers(client) < 0) {
        esp_http_client_cleanup(client);
        return false;
    }

    int status = esp_http_client_get_status_code(client);
    char body[192] = {0};
    int rd = esp_http_client_read(client, body, sizeof(body) - 1);
    esp_http_client_cleanup(client);

    if (status != 200 || rd <= 0) {
        ESP_LOGW(TAG, "GET /api/v2/time failed: status=%d", status);
        return false;
    }
    body[rd] = '\0';

    cJSON *json = cJSON_Parse(body);
    if (json == NULL) return false;
    const cJSON *ts = cJSON_GetObjectItemCaseSensitive(json, "unix_ts");
    int64_t unix_ts = cJSON_IsNumber(ts) ? (int64_t)ts->valuedouble : 0;
    cJSON_Delete(json);

    if (unix_ts < MIN_VALID_UNIX_TS) {
        ESP_LOGW(TAG, "Invalid unix_ts from /api/v2/time: %lld", (long long)unix_ts);
        return false;
    }

    struct timeval tv = {.tv_sec = (time_t)unix_ts, .tv_usec = 0};
    settimeofday(&tv, NULL);
    ESP_LOGI(TAG, "HTTP time fallback synced: unix_ts=%lld", (long long)unix_ts);
    return true;
}

bool lumo_time_ensure_synced(const char *backend_base_url, uint32_t sntp_wait_ms)
{
    if (lumo_time_is_synced()) return true;
    if (!lumo_uplink_is_online()) return false;
    const int64_t deadline = esp_timer_get_time() + (int64_t)sntp_wait_ms * 1000LL;
    while (esp_timer_get_time() < deadline) {
        if (lumo_time_is_synced()) return true;
        vTaskDelay(pdMS_TO_TICKS(200));
    }
    return lumo_time_sync_http_fallback(backend_base_url);
}

bool lumo_time_force_resync(const char *backend_base_url)
{
    return lumo_time_sync_http_fallback(backend_base_url);
}
