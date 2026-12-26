#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif
#include "lumo_event_queue.h"

#include <stdio.h>
#include <string.h>
#include <unistd.h>

#include "storage/lumo_storage.h"

#ifdef ESP_PLATFORM
#include "cJSON.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#endif

#define QUEUE_FILE_MAGIC   0x4C554D51U
#define QUEUE_FILE_VERSION 2U

typedef struct {
    uint32_t magic;
    uint32_t version;
    uint32_t count;
    uint32_t crc32;
    lumo_queued_event_t items[LUMO_EVENT_QUEUE_CAP];
} queue_disk_blob_t;

static uint32_t blob_crc32(const queue_disk_blob_t *b)
{
    uint32_t crc = 0xFFFFFFFFU;
    const uint8_t *p = (const uint8_t *)&b->magic;
    size_t len = sizeof(b->magic) + sizeof(b->version) + sizeof(b->count);
    for (size_t i = 0; i < len; i++) {
        crc ^= p[i];
        for (int k = 0; k < 8; k++) crc = (crc >> 1) ^ (0xEDB88320U & (uint32_t)-(int32_t)(crc & 1U));
    }
    const size_t items_bytes = (size_t)b->count * sizeof(lumo_queued_event_t);
    const uint8_t *ip = (const uint8_t *)b->items;
    for (size_t i = 0; i < items_bytes; i++) {
        crc ^= ip[i];
        for (int k = 0; k < 8; k++) crc = (crc >> 1) ^ (0xEDB88320U & (uint32_t)-(int32_t)(crc & 1U));
    }
    return ~crc;
}

static const char *TAG = "LUMO_QUEUE";
static char s_persist_path[128] = LUMO_EVENT_QUEUE_PATH;
static lumo_queued_event_t s_items[LUMO_EVENT_QUEUE_CAP];
static size_t s_count = 0;
static queue_disk_blob_t s_disk_blob;

#ifdef ESP_PLATFORM
static SemaphoreHandle_t s_mutex = NULL;
static void lock_q(void) { if (s_mutex) xSemaphoreTake(s_mutex, portMAX_DELAY); }
static void unlock_q(void) { if (s_mutex) xSemaphoreGive(s_mutex); }
#else
static void lock_q(void) {}
static void unlock_q(void) {}
#endif

static bool try_load_blob_file(const char *path)
{
    FILE *fp = fopen(path, "rb");
    if (fp == NULL) return false;
    bool loaded = false;
    if (fread(&s_disk_blob, 1, sizeof(s_disk_blob), fp) == sizeof(s_disk_blob) &&
        s_disk_blob.magic == QUEUE_FILE_MAGIC &&
        s_disk_blob.version == QUEUE_FILE_VERSION &&
        s_disk_blob.count <= LUMO_EVENT_QUEUE_CAP &&
        s_disk_blob.crc32 == blob_crc32(&s_disk_blob)) {
        s_count = (size_t)s_disk_blob.count;
        if (s_count > 0) {
            memcpy(s_items, s_disk_blob.items, s_count * sizeof(lumo_queued_event_t));
            for (size_t i = 0; i < s_count; i++) {
                s_items[i].event_uuid[sizeof(s_items[i].event_uuid) - 1U] = '\0';
                s_items[i].source[sizeof(s_items[i].source) - 1U] = '\0';
                s_items[i].band_mac[sizeof(s_items[i].band_mac) - 1U] = '\0';
                s_items[i].band_name[sizeof(s_items[i].band_name) - 1U] = '\0';
            }
        }
        loaded = true;
    }
    fclose(fp);
    return loaded;
}

static void persist_locked(void)
{
    if (s_persist_path[0] == '\0') return;
    char tmp[136];
    snprintf(tmp, sizeof(tmp), "%s.tmp", s_persist_path);
    FILE *fp = fopen(tmp, "wb");
    if (fp == NULL) return;

    memset(&s_disk_blob, 0, sizeof(s_disk_blob));
    s_disk_blob.magic = QUEUE_FILE_MAGIC;
    s_disk_blob.version = QUEUE_FILE_VERSION;
    s_disk_blob.count = (uint32_t)s_count;
    if (s_count > 0) {
        memcpy(s_disk_blob.items, s_items, s_count * sizeof(lumo_queued_event_t));
    }
    s_disk_blob.crc32 = blob_crc32(&s_disk_blob);
    size_t written = fwrite(&s_disk_blob, 1, sizeof(s_disk_blob), fp);
    bool synced = written == sizeof(s_disk_blob) && fflush(fp) == 0 && fsync(fileno(fp)) == 0;
    if (fclose(fp) != 0) synced = false;
    if (!synced || rename(tmp, s_persist_path) != 0) {
        (void)remove(tmp);
    }
}

void lumo_event_queue_init(const char *persist_path_or_null)
{
#ifdef ESP_PLATFORM
    if (s_mutex == NULL) s_mutex = xSemaphoreCreateMutex();
#endif
    lock_q();
    memset(s_items, 0, sizeof(s_items));
    s_count = 0;
    if (persist_path_or_null != NULL && persist_path_or_null[0] != '\0') {
        snprintf(s_persist_path, sizeof(s_persist_path), "%s", persist_path_or_null);
    } else {
        snprintf(s_persist_path, sizeof(s_persist_path), "%s", LUMO_EVENT_QUEUE_PATH);
    }

    char tmp[136];
    snprintf(tmp, sizeof(tmp), "%s.tmp", s_persist_path);
    if (!try_load_blob_file(s_persist_path) && try_load_blob_file(tmp)) {
        (void)rename(tmp, s_persist_path);
    }
    (void)remove(tmp);
#ifdef ESP_PLATFORM
    ESP_LOGI(TAG, "Offline queue ready (%u queued events at %s)", (unsigned)s_count, s_persist_path);
#else
    (void)TAG;
#endif
    unlock_q();
}

size_t lumo_event_queue_count(void)
{
    lock_q();
    size_t c = s_count;
    unlock_q();
    return c;
}

bool lumo_event_queue_push(const lumo_queued_event_t *ev)
{
    if (ev == NULL) return false;
    lock_q();
    if (s_count >= LUMO_EVENT_QUEUE_CAP) {
        /* Evict oldest non-safety event first so SOS / critical_fall survive. */
        size_t evict_idx = 0;
        for (size_t i = 0; i < s_count; i++) {
            if (s_items[i].kind != LUMO_QEV_SAFETY) {
                evict_idx = i;
                break;
            }
        }
        if (evict_idx + 1U < s_count) {
            memmove(&s_items[evict_idx], &s_items[evict_idx + 1U],
                    (s_count - evict_idx - 1U) * sizeof(lumo_queued_event_t));
        }
        s_count--;
    }
    s_items[s_count++] = *ev;
    persist_locked();
    unlock_q();
    return true;
}

bool lumo_event_queue_peek(lumo_queued_event_t *out)
{
    if (out == NULL) return false;
    lock_q();
    bool ok = s_count > 0;
    if (ok) *out = s_items[0];
    unlock_q();
    return ok;
}

bool lumo_event_queue_pop(lumo_queued_event_t *out)
{
    lock_q();
    if (s_count == 0) {
        unlock_q();
        return false;
    }
    if (out != NULL) *out = s_items[0];
    if (s_count > 1U) {
        memmove(&s_items[0], &s_items[1], (s_count - 1U) * sizeof(lumo_queued_event_t));
    }
    s_count--;
    persist_locked();
    unlock_q();
    return true;
}

void lumo_event_queue_clear(void)
{
    lock_q();
    s_count = 0;
    memset(s_items, 0, sizeof(s_items));
    persist_locked();
    unlock_q();
}

static const char *safety_event_name(lumo_safety_kind_t k)
{
    switch (k) {
    case LUMO_SAFETY_CRITICAL_FALL: return "critical_fall";
    case LUMO_SAFETY_SOFT_FALL:     return "soft_fall";
    case LUMO_SAFETY_SOS_BUTTON:    return "sos_button";
    default:                        return "sos_button";
    }
}

bool lumo_event_queue_format_json(const lumo_queued_event_t *ev,
                                  uint64_t now_uptime_ms,
                                  char *out,
                                  size_t out_len)
{
    if (ev == NULL || out == NULL || out_len == 0) return false;
    uint64_t offset_ms = 0;
    if (ev->occurred_at == 0 && now_uptime_ms >= ev->created_uptime_ms) {
        offset_ms = now_uptime_ms - ev->created_uptime_ms;
    }

    int n = -1;
    if (ev->kind == LUMO_QEV_CHECKIN) {
        const char *src = ev->source[0] ? ev->source : "hub_button";
        n = snprintf(out, out_len,
                     "{\"type\":\"checkin_event\",\"event_uuid\":\"%s\","
                     "\"occurred_at\":%lld,\"uptime_offset_ms\":%llu,\"source\":\"%s\"}",
                     ev->event_uuid,
                     (long long)ev->occurred_at,
                     (unsigned long long)offset_ms,
                     src);
    } else if (ev->kind == LUMO_QEV_SAFETY) {
        char slot_str[8], cls_str[8], conf_str[8];
        if (ev->band_slot == 1 || ev->band_slot == 2) snprintf(slot_str, sizeof(slot_str), "%u", ev->band_slot);
        else snprintf(slot_str, sizeof(slot_str), "null");
        if (ev->ai_class >= 0 && ev->ai_class <= 4) snprintf(cls_str, sizeof(cls_str), "%d", ev->ai_class);
        else snprintf(cls_str, sizeof(cls_str), "null");
        if (ev->ai_conf_pct >= 0 && ev->ai_conf_pct <= 100) snprintf(conf_str, sizeof(conf_str), "%d", ev->ai_conf_pct);
        else snprintf(conf_str, sizeof(conf_str), "null");

        n = snprintf(out, out_len,
                     "{\"type\":\"safety_event\",\"event_uuid\":\"%s\","
                     "\"occurred_at\":%lld,\"uptime_offset_ms\":%llu,"
                     "\"event\":\"%s\",\"band_slot\":%s,"
                     "\"ai_class\":%s,\"ai_confidence_pct\":%s}",
                     ev->event_uuid,
                     (long long)ev->occurred_at,
                     (unsigned long long)offset_ms,
                     safety_event_name(ev->safety_kind),
                     slot_str, cls_str, conf_str);
    } else if (ev->kind == LUMO_QEV_LOCAL_ACK) {
        n = snprintf(out, out_len,
                     "{\"type\":\"local_ack\",\"event_uuid\":\"%s\","
                     "\"occurred_at\":%lld,\"uptime_offset_ms\":%llu}",
                     ev->event_uuid,
                     (long long)ev->occurred_at,
                     (unsigned long long)offset_ms);
    } else if (ev->kind == LUMO_QEV_BAND_DISCOVERED) {
        uint8_t slot = (ev->band_slot == 1U || ev->band_slot == 2U) ? ev->band_slot : 1U;
        const char *bname = ev->band_name[0] ? ev->band_name : "LUMO Band v2";
#ifdef ESP_PLATFORM
        char qr[sizeof(ev->band_mac) + sizeof("LUMOBAND:")];
        snprintf(qr, sizeof(qr), "LUMOBAND:%s", ev->band_mac);
        cJSON *message = cJSON_CreateObject();
        if (!message) return false;
        const bool ok = cJSON_AddStringToObject(message, "type", "band_discovered") &&
            cJSON_AddStringToObject(message, "event_uuid", ev->event_uuid) &&
            cJSON_AddNumberToObject(message, "occurred_at", (double)ev->occurred_at) &&
            cJSON_AddNumberToObject(message, "uptime_offset_ms", (double)offset_ms) &&
            cJSON_AddStringToObject(message, "ble_mac", ev->band_mac) &&
            cJSON_AddNumberToObject(message, "suggested_slot", slot) &&
            cJSON_AddNumberToObject(message, "rssi_dbm", ev->band_rssi_dbm) &&
            cJSON_AddStringToObject(message, "device_name", bname) &&
            cJSON_AddStringToObject(message, "qr_payload", qr) &&
            cJSON_PrintPreallocated(message, out, (int)out_len, false);
        cJSON_Delete(message);
        return ok;
#else
        char esc_mac[64], esc_name[96];
        size_t mi = 0, ni = 0;
        for (const char *p = ev->band_mac; *p && mi + 2U < sizeof(esc_mac); p++) {
            if (*p == '"' || *p == '\\') esc_mac[mi++] = '\\';
            if ((unsigned char)*p >= 0x20U) esc_mac[mi++] = *p;
        }
        esc_mac[mi] = '\0';
        for (const char *p = bname; *p && ni + 2U < sizeof(esc_name); p++) {
            if (*p == '"' || *p == '\\') esc_name[ni++] = '\\';
            if ((unsigned char)*p >= 0x20U) esc_name[ni++] = *p;
        }
        esc_name[ni] = '\0';
        n = snprintf(out, out_len,
                     "{\"type\":\"band_discovered\",\"event_uuid\":\"%s\","
                     "\"occurred_at\":%lld,\"uptime_offset_ms\":%llu,"
                     "\"ble_mac\":\"%s\",\"suggested_slot\":%u,"
                     "\"rssi_dbm\":%d,\"device_name\":\"%s\","
                     "\"qr_payload\":\"LUMOBAND:%s\"}",
                     ev->event_uuid,
                     (long long)ev->occurred_at,
                     (unsigned long long)offset_ms,
                     esc_mac,
                     (unsigned)slot,
                     (int)ev->band_rssi_dbm,
                     esc_name,
                     esc_mac);
#endif
    }
    return n > 0 && (size_t)n < out_len;
}
