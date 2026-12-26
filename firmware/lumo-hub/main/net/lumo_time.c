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
#include "esp_sntp.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include "net/lumo_lte_pppos.h"
#include "net/lumo_uplink.h"

static const char *TAG = "LUMO_TIME";
#define MIN_VALID_UNIX_TS 1704067200LL /* 2024-01-01T00:00:00Z */
static volatile bool s_time_authoritative = false;

static void time_sync_notification_cb(struct timeval *tv)
{
    (void)tv;
    s_time_authoritative = true;
}

static int64_t parse_build_unix_utc(void)
{
    static const char *const k_months[] = {
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    };
    const char *d = __DATE__;
    const char *t = __TIME__;
    int mon = 1;
    for (int i = 0; i < 12; i++) {
        if (strncmp(d, k_months[i], 3) == 0) {
            mon = i + 1;
            break;
        }
    }
    int day = atoi(d + 4);
    int year = atoi(d + 7);
    int hh = atoi(t);
    int mm = atoi(t + 3);
    int ss = atoi(t + 6);
    if (year < 2024 || mon < 1 || mon > 12 || day < 1 || day > 31) {
        return MIN_VALID_UNIX_TS;
    }
    int64_t y = year - (mon <= 2 ? 1 : 0);
    int64_t era = (y >= 0 ? y : y - 399) / 400;
    int64_t yoe = y - era * 400;
    int64_t m = mon;
    int64_t doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + day - 1;
    int64_t doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    int64_t days = era * 146097 + doe - 719468;
    return days * 86400LL + (int64_t)hh * 3600LL + (int64_t)mm * 60LL + (int64_t)ss;
}

void lumo_time_init(void)
{
    setenv("TZ", "ICT-7", 1);
    tzset();

    const int64_t provisional_ts = parse_build_unix_utc();
    if ((int64_t)time(NULL) < provisional_ts) {
        struct timeval tv = {.tv_sec = (time_t)provisional_ts, .tv_usec = 0};
        settimeofday(&tv, NULL);
    }

    esp_sntp_config_t config = {
        .start = true,
        .server_from_dhcp = false,
        .renew_servers_after_new_IP = false,
        .index_of_first_server = 0,
#if defined(CONFIG_LWIP_SNTP_MAX_SERVERS) && (CONFIG_LWIP_SNTP_MAX_SERVERS >= 2)
        .num_of_servers = 2,
        .servers = {"time.google.com", "pool.ntp.org"},
#else
        .num_of_servers = 1,
        .servers = {"time.google.com"},
#endif
        .smooth_sync = true,
        .ip_event_to_renew = IP_EVENT_STA_GOT_IP,
        .sync_cb = time_sync_notification_cb,
    };
    esp_netif_sntp_deinit();
    esp_netif_sntp_init(&config);
    ESP_LOGI(TAG, "SNTP started (TZ=ICT-7, servers=time.google.com, pool.ntp.org)");
}

void lumo_time_on_ppp_got_ip(void)
{
    if (!s_time_authoritative) {
        (void)esp_sntp_restart();
    }
}

bool lumo_time_is_synced(void)
{
    return s_time_authoritative && (int64_t)time(NULL) >= MIN_VALID_UNIX_TS;
}

int64_t lumo_time_now_unix(void)
{
    return lumo_time_is_synced() ? (int64_t)time(NULL) : 0;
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
    int url_len = snprintf(url, sizeof(url), "%.*s/api/v2/time", (int)blen, backend_base_url);
    if (url_len < 0 || (size_t)url_len >= sizeof(url)) return false;

    esp_http_client_config_t cfg = {
        .url = url,
        .method = HTTP_METHOD_GET,
        .timeout_ms = 5000,
        .crt_bundle_attach = (strncmp(url, "https://", 8) == 0) ? esp_crt_bundle_attach : NULL,
        .skip_cert_common_name_check = false,
        .disable_auto_redirect = true,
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
    char body[256] = {0};
    size_t total = 0;
    while (total + 1U < sizeof(body)) {
        int rd = esp_http_client_read(client, body + total, (int)(sizeof(body) - 1U - total));
        if (rd < 0) {
            total = 0;
            break;
        }
        if (rd == 0) break;
        total += (size_t)rd;
    }
    esp_http_client_cleanup(client);

    if (status != 200 || total == 0U) {
        ESP_LOGW(TAG, "GET /api/v2/time failed: status=%d", status);
        return false;
    }
    body[total] = '\0';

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
    s_time_authoritative = true;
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
