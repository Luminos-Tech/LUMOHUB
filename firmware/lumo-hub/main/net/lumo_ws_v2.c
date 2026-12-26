#include "lumo_ws_v2.h"

#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "sdkconfig.h"
#include "cJSON.h"
#include "esp_crt_bundle.h"
#include "esp_log.h"
#include "esp_random.h"
#include "esp_timer.h"
#include "esp_websocket_client.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"

#include "hw/lumo_hw.h"
#include "net/lumo_event_queue.h"
#include "net/lumo_hmac.h"
#include "net/lumo_lte_pppos.h"
#include "net/lumo_time.h"
#include "net/lumo_uplink.h"

static const char *TAG = "WS_V2";

#define WS_PING_INTERVAL_MS 25000U
#define WS_RX_TIMEOUT_MS    55000U
#define WS_HEARTBEAT_MS     60000U
#define WS_BACKOFF_MIN_MS   1000U
#define WS_BACKOFF_MAX_MS   30000U

char *lumo_ws_codec_build_hello(const lumo_hub_config_t *cfg);
char *lumo_ws_codec_build_heartbeat(void);
void lumo_ws_codec_apply_sync_config(lumo_hub_config_t *cfg, const cJSON *msg);

static lumo_hub_config_t *s_cfg = NULL;
static lumo_ws_v2_callbacks_t s_cbs;
static esp_websocket_client_handle_t s_client = NULL;
static SemaphoreHandle_t s_client_mux = NULL;
static TaskHandle_t s_ws_task = NULL;

static atomic_bool s_ws_ready = false;
static atomic_bool s_ws_closed = false;
static atomic_bool s_auth_rejected = false;
static portMUX_TYPE s_rx_lock = portMUX_INITIALIZER_UNLOCKED;
static uint64_t s_last_rx_ms = 0;
static char *s_pending_sync_json = NULL;

static void queue_sync_config_json(cJSON *msg)
{
    char *copy = cJSON_PrintUnformatted(msg);
    if (!copy) return;
    portENTER_CRITICAL(&s_rx_lock); char *old = s_pending_sync_json; s_pending_sync_json = copy; portEXIT_CRITICAL(&s_rx_lock);
    free(old);
    lumo_ws_v2_kick_queue_drain();
}

static void process_pending_sync_config(void)
{
    portENTER_CRITICAL(&s_rx_lock); char *raw = s_pending_sync_json; s_pending_sync_json = NULL; portEXIT_CRITICAL(&s_rx_lock);
    if (!raw) return;
    cJSON *msg = cJSON_Parse(raw);
    free(raw);
    if (!msg) return;
    lumo_ws_codec_apply_sync_config(s_cfg, msg);
    if (s_cbs.on_sync_config) s_cbs.on_sync_config(s_cfg, s_cbs.ctx);
    cJSON_Delete(msg);
}

static uint64_t now_ms(void) { return (uint64_t)(esp_timer_get_time() / 1000ULL); }
static void set_last_rx_ms(uint64_t ts) { portENTER_CRITICAL(&s_rx_lock); s_last_rx_ms = ts; portEXIT_CRITICAL(&s_rx_lock); }
static uint64_t get_last_rx_ms(void) { portENTER_CRITICAL(&s_rx_lock); uint64_t ts = s_last_rx_ms; portEXIT_CRITICAL(&s_rx_lock); return ts; }

static bool send_text_raw(const char *txt)
{
    if (!txt || !s_client_mux) return false;
    if (xSemaphoreTake(s_client_mux, pdMS_TO_TICKS(500)) != pdTRUE) return false;
    bool sent = false;
    esp_websocket_client_handle_t c = s_client;
    if (c && esp_websocket_client_is_connected(c)) {
        int len = (int)strlen(txt);
        sent = esp_websocket_client_send_text(c, txt, len, pdMS_TO_TICKS(2000)) == len;
    }
    xSemaphoreGive(s_client_mux);
    return sent;
}

static void maybe_send_heartbeat(uint64_t t, bool *prev_ac, uint64_t *ac_followup_ms, uint64_t *last_hb)
{
    lumo_power_status_t pwr;
    lumo_hw_read_power_detail(&pwr);
    const bool ac_lost = *prev_ac && !pwr.is_charging_ac;
    *prev_ac = pwr.is_charging_ac;
    if (pwr.is_charging_ac) *ac_followup_ms = 0ULL;
    const bool followup_due = (*ac_followup_ms > 0ULL && t >= *ac_followup_ms);
    if (!ac_lost && !followup_due && (t - *last_hb) < lumo_uplink_get_heartbeat_ms()) return;
    char *hb = lumo_ws_codec_build_heartbeat();
    if (hb) { (void)send_text_raw(hb); cJSON_free(hb); }
    *last_hb = t;
    *ac_followup_ms = ac_lost ? (t + 35000ULL) : (followup_due ? 0ULL : *ac_followup_ms);
}

static uint8_t clamp_pct(const cJSON *item, uint8_t fallback)
{
    if (!cJSON_IsNumber(item)) return fallback;
    return (item->valueint <= 0) ? 0U : (item->valueint >= 100) ? 100U : (uint8_t)item->valueint;
}

static void handle_ws_frame(const char *text)
{
    cJSON *msg = cJSON_Parse(text);
    if (!msg) return;
    const cJSON *type_j = cJSON_GetObjectItemCaseSensitive(msg, "type");
    if (!cJSON_IsString(type_j)) { cJSON_Delete(msg); return; }
    const char *t = type_j->valuestring;

    if (strcmp(t, "ready") == 0) {
        s_ws_ready = true;
        ESP_LOGI(TAG, "/ws/lumo ready");
        char *hello = lumo_ws_codec_build_hello(s_cfg);
        if (hello) { (void)send_text_raw(hello); cJSON_free(hello); }
        char *hb = lumo_ws_codec_build_heartbeat();
        if (hb) { (void)send_text_raw(hb); cJSON_free(hb); }
        if (s_cbs.on_sync_voices) s_cbs.on_sync_voices(s_cbs.ctx);
        lumo_ws_v2_kick_queue_drain();
    } else if (strcmp(t, "sync_config") == 0) {
        queue_sync_config_json(msg);
    } else if (strcmp(t, "play_voice_slot") == 0 && s_cbs.on_play_voice_slot) {
        const cJSON *sk = cJSON_GetObjectItemCaseSensitive(msg, "slot_key");
        const cJSON *vol = cJSON_GetObjectItemCaseSensitive(msg, "volume");
        if (cJSON_IsString(sk)) {
            s_cbs.on_play_voice_slot(sk->valuestring, clamp_pct(vol, s_cfg->speaker_volume), s_cbs.ctx);
        }
    } else if (strcmp(t, "speak") == 0 && s_cbs.on_speak) {
        const cJSON *jid = cJSON_GetObjectItemCaseSensitive(msg, "job_id");
        const cJSON *ap = cJSON_GetObjectItemCaseSensitive(msg, "audio_path");
        const cJSON *vol = cJSON_GetObjectItemCaseSensitive(msg, "volume");
        const cJSON *sha = cJSON_GetObjectItemCaseSensitive(msg, "sha256");
        if (cJSON_IsString(ap)) {
            s_cbs.on_speak(cJSON_IsString(jid) ? jid->valuestring : "", ap->valuestring,
                           clamp_pct(vol, s_cfg->speaker_volume),
                           cJSON_IsString(sha) ? sha->valuestring : NULL, s_cbs.ctx);
        }
    } else if (strcmp(t, "clear_alarm") == 0 && s_cbs.on_clear_alarm) {
        s_cbs.on_clear_alarm(s_cbs.ctx);
    } else if (strcmp(t, "sync_voices") == 0 && s_cbs.on_sync_voices) {
        s_cbs.on_sync_voices(s_cbs.ctx);
    } else if (strcmp(t, "self_test") == 0 && s_cbs.on_self_test) {
        s_cbs.on_self_test(s_cbs.ctx);
    } else if (strcmp(t, "ota_update") == 0 && s_cbs.on_ota_update) {
        const cJSON *u = cJSON_GetObjectItemCaseSensitive(msg, "url");
        const cJSON *v = cJSON_GetObjectItemCaseSensitive(msg, "version");
        const cJSON *s = cJSON_GetObjectItemCaseSensitive(msg, "sha256");
        if (cJSON_IsString(u) && cJSON_IsString(v)) {
            s_cbs.on_ota_update(u->valuestring, v->valuestring,
                                cJSON_IsString(s) ? s->valuestring : "", s_cbs.ctx);
        }
    }
    cJSON_Delete(msg);
}

static void ws_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data_ptr)
{
    (void)arg; (void)base;
    static char rx_buf[4096];
    static size_t rx_len = 0, frame_base = 0;
    static bool receiving_text;
    esp_websocket_event_data_t *d = (esp_websocket_event_data_t *)data_ptr;

    if (id == WEBSOCKET_EVENT_CONNECTED) {
        rx_len = frame_base = 0; receiving_text = false; s_ws_ready = false; s_ws_closed = false; set_last_rx_ms(now_ms());
    } else if (id == WEBSOCKET_EVENT_DISCONNECTED || id == WEBSOCKET_EVENT_CLOSED) {
        rx_len = frame_base = 0; receiving_text = false; s_ws_ready = false; s_ws_closed = true;
    } else if (id == WEBSOCKET_EVENT_DATA && d != NULL) {
        set_last_rx_ms(now_ms());
        if (d->op_code == 0x8 && d->data_len >= 2) {
            unsigned code = ((unsigned)(uint8_t)d->data_ptr[0] << 8) | (uint8_t)d->data_ptr[1];
            ESP_LOGW(TAG, "Server closed WS: code=%u", code);
            if (code == 1008) s_auth_rejected = true;
        } else if (d->op_code == 0x1 || d->op_code == 0x0) {
            if (d->payload_offset == 0) {
                if (d->op_code == 0x1) {
                    rx_len = 0;
                    receiving_text = true;
                }
                frame_base = rx_len;
            }
            if (!receiving_text || d->data_len < 0 || d->payload_len < 0 || d->payload_offset < 0 ||
                (size_t)d->payload_offset != rx_len - frame_base ||
                (size_t)d->payload_len >= sizeof(rx_buf) - frame_base ||
                d->payload_offset > d->payload_len ||
                (size_t)d->data_len > (size_t)(d->payload_len - d->payload_offset) ||
                (size_t)d->data_len >= sizeof(rx_buf) - rx_len) {
                receiving_text = false;
                rx_len = frame_base = 0;
                return;
            }
            if (d->data_len) memcpy(rx_buf + rx_len, d->data_ptr, (size_t)d->data_len);
            rx_len += (size_t)d->data_len;
            if (d->fin && rx_len - frame_base == (size_t)d->payload_len) {
                rx_buf[rx_len] = '\0';
                handle_ws_frame(rx_buf);
                receiving_text = false;
                rx_len = frame_base = 0;
            }
        }
    }
}

static void drain_event_queue(void)
{
    lumo_queued_event_t ev;
    char json[512];
    int budget = 8;
    while (s_ws_ready && budget-- > 0 && lumo_event_queue_peek(&ev)) {
        if (!lumo_event_queue_format_json(&ev, now_ms(), json, sizeof(json))) {
            (void)lumo_event_queue_pop(NULL);
            continue;
        }
        if (!send_text_raw(json)) break;
        (void)lumo_event_queue_pop(NULL);
    }
}

static void ws_client_task(void *arg)
{
    (void)arg;
    uint32_t backoff_ms = WS_BACKOFF_MIN_MS;
    char ws_url[200], empty_sha[65], hdr_str[320];
    lumo_hmac_sha256_bytes((const uint8_t *)"", 0, empty_sha);

    for (;;) {
        if (!lumo_uplink_is_online() || !s_cfg->has_secret ||
            !lumo_derive_ws_url(s_cfg->backend_base_url, ws_url, sizeof(ws_url)) ||
            !lumo_net_ws_url_is_allowed(ws_url, LUMO_STRICT_TLS_ENABLED) ||
            !lumo_time_ensure_synced(s_cfg->backend_base_url, 2000)) {
            vTaskDelay(pdMS_TO_TICKS(1500));
            continue;
        }

        char nonce[33];
        lumo_hmac_headers_t h;
        lumo_hmac_generate_nonce(nonce);
        if (!lumo_hmac_sign_with_body_hash(s_cfg->device_secret, s_cfg->serial_code,
                                           "GET", "/ws/lumo", lumo_time_now_unix(),
                                           nonce, empty_sha, &h) ||
            !lumo_hmac_format_crlf_headers(&h, hdr_str, sizeof(hdr_str))) {
            vTaskDelay(pdMS_TO_TICKS(2000));
            continue;
        }

        s_ws_ready = false; s_ws_closed = false; s_auth_rejected = false;
        esp_websocket_client_config_t wcfg = {
            .uri = ws_url, .headers = hdr_str,
            .crt_bundle_attach = (strncmp(ws_url, "wss://", 6) == 0) ? esp_crt_bundle_attach : NULL,
            .disable_auto_reconnect = true, .network_timeout_ms = 10000,
            .task_stack = 8192, .buffer_size = 2048,
        };
        esp_websocket_client_handle_t client = esp_websocket_client_init(&wcfg);
        if (client && esp_websocket_register_events(client, WEBSOCKET_EVENT_ANY, ws_event_handler, NULL) == ESP_OK) {
            xSemaphoreTake(s_client_mux, portMAX_DELAY);
            s_client = client;
            xSemaphoreGive(s_client_mux);
        }
        if (s_client == NULL || esp_websocket_client_start(client) != ESP_OK) {
            xSemaphoreTake(s_client_mux, portMAX_DELAY);
            s_client = NULL;
            xSemaphoreGive(s_client_mux);
            if (client) esp_websocket_client_destroy(client);
            vTaskDelay(pdMS_TO_TICKS(backoff_ms));
            backoff_ms = (backoff_ms * 2U > WS_BACKOFF_MAX_MS) ? WS_BACKOFF_MAX_MS : backoff_ms * 2U;
            continue;
        }

        lumo_power_status_t pwr_init;
        lumo_hw_read_power_detail(&pwr_init);
        bool prev_ac = pwr_init.is_charging_ac;
        uint64_t last_ping = now_ms(), last_hb = now_ms(), conn_start = now_ms(), ready_since_ms = 0ULL, ac_followup_ms = 0ULL;
        while (!s_ws_closed && lumo_uplink_is_online()) {
            uint64_t t = now_ms();
            process_pending_sync_config();
            if (s_ws_ready) {
                if (ready_since_ms == 0ULL) ready_since_ms = t;
                if (t - ready_since_ms >= 20000ULL) backoff_ms = WS_BACKOFF_MIN_MS;
                drain_event_queue();
                if (t - last_ping >= WS_PING_INTERVAL_MS) { (void)send_text_raw("{\"type\":\"ping\"}"); last_ping = t; }
                maybe_send_heartbeat(t, &prev_ac, &ac_followup_ms, &last_hb);
                uint64_t last_rx = get_last_rx_ms();
                uint64_t now_chk = now_ms();
                if (now_chk > last_rx && (now_chk - last_rx) >= WS_RX_TIMEOUT_MS) break;
            } else if (t - conn_start >= 12000U) { break; }
            (void)ulTaskNotifyTake(pdTRUE, pdMS_TO_TICKS(500));
        }

        xSemaphoreTake(s_client_mux, portMAX_DELAY);
        s_client = NULL;
        s_ws_ready = false;
        xSemaphoreGive(s_client_mux);
        (void)esp_websocket_client_stop(client);
        (void)esp_websocket_client_destroy(client);

        if (s_auth_rejected) (void)lumo_time_force_resync(s_cfg->backend_base_url);
        vTaskDelay(pdMS_TO_TICKS(backoff_ms + (esp_random() % 500U)));
        backoff_ms = (backoff_ms * 2U > WS_BACKOFF_MAX_MS) ? WS_BACKOFF_MAX_MS : backoff_ms * 2U;
    }
}

esp_err_t lumo_ws_v2_start(lumo_hub_config_t *cfg, const lumo_ws_v2_callbacks_t *callbacks)
{
    if (!cfg || !callbacks) return ESP_ERR_INVALID_ARG;
    if (!s_client_mux) {
        s_client_mux = xSemaphoreCreateMutex();
        if (!s_client_mux) return ESP_ERR_NO_MEM;
    }
    s_cfg = cfg;
    s_cbs = *callbacks;
    if (xTaskCreatePinnedToCore(ws_client_task, "ws_client_task", 8192, NULL, 8, &s_ws_task, 0) != pdPASS) return ESP_ERR_NO_MEM;
    return ESP_OK;
}
bool lumo_ws_v2_is_ready(void) { return s_ws_ready; }
bool lumo_ws_v2_send_voice_sync_ack(int voice_message_id, const char *sha256_hex)
{
    if (!s_ws_ready || !sha256_hex) return false;
    cJSON *ack = cJSON_CreateObject();
    if (!ack) return false;
    cJSON_AddStringToObject(ack, "type", "voice_sync_ack");
    cJSON_AddNumberToObject(ack, "voice_message_id", voice_message_id);
    cJSON_AddStringToObject(ack, "sha256", sha256_hex);
    cJSON_AddStringToObject(ack, "status", "synced");
    char *txt = cJSON_PrintUnformatted(ack);
    bool ok = txt != NULL && send_text_raw(txt);
    cJSON_free(txt); cJSON_Delete(ack);
    return ok;
}
void lumo_ws_v2_kick_queue_drain(void) { if (s_ws_task) xTaskNotifyGive(s_ws_task); }
