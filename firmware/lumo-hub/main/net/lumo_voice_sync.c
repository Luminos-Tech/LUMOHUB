#include "lumo_http_v2.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "cJSON.h"
#include "esp_crt_bundle.h"
#include "esp_http_client.h"
#include "esp_log.h"

#include "net/lumo_hmac.h"
#include "net/lumo_lte_pppos.h"
#include "net/lumo_time.h"
#include "net/lumo_wav_verify.h"
#include "storage/lumo_storage.h"

static const char *TAG = "VOICE_SYNC";
#define VOICE_DL_CHUNK_BYTES 4096U

/* Internal helpers exported by lumo_http_v2.c */
bool lumo_http_v2_build_url(const char *base_url, const char *path, char *out, size_t out_len);
void lumo_http_v2_apply_hmac(esp_http_client_handle_t client, const lumo_hmac_headers_t *h);
bool lumo_http_v2_sign_request(const lumo_hub_config_t *cfg,
                               const char *method,
                               const char *path,
                               const char *body_sha256_hex,
                               lumo_hmac_headers_t *out);

static esp_err_t download_and_verify_slot(const lumo_hub_config_t *cfg,
                                          int vid,
                                          lumo_voice_slot_t slot,
                                          const char *expected_sha)
{
    char path[96], url[288], tmp_path[128], empty_sha[65];
    snprintf(path, sizeof(path), "/api/v2/device/voice-messages/%d/audio", vid);
    if (!lumo_storage_voice_tmp_path(slot, tmp_path, sizeof(tmp_path))) return ESP_ERR_INVALID_ARG;
    lumo_hmac_sha256_bytes((const uint8_t *)"", 0, empty_sha);

    lumo_hmac_headers_t hdrs;
    if (!lumo_http_v2_build_url(cfg->backend_base_url, path, url, sizeof(url)) ||
        !lumo_http_v2_sign_request(cfg, "GET", path, empty_sha, &hdrs)) {
        return ESP_FAIL;
    }

    esp_http_client_config_t hcfg = {
        .url = url,
        .method = HTTP_METHOD_GET,
        .timeout_ms = 25000,
        .crt_bundle_attach = (strncmp(url, "https://", 8) == 0) ? esp_crt_bundle_attach : NULL,
        .buffer_size = VOICE_DL_CHUNK_BYTES,
        .user_agent = "ESP32/LUMO-Hub-v2",
    };
    esp_http_client_handle_t client = esp_http_client_init(&hcfg);
    if (!client) return ESP_ERR_NO_MEM;
    lumo_http_v2_apply_hmac(client, &hdrs);

    if (esp_http_client_open(client, 0) != ESP_OK || esp_http_client_fetch_headers(client) < 0 ||
        esp_http_client_get_status_code(client) != 200) {
        esp_http_client_cleanup(client);
        return ESP_FAIL;
    }

    size_t total_b = 0, free_b = 0;
    const lumo_storage_profile_t *prof = lumo_storage_get_profile();
    if (lumo_storage_get_space(&total_b, &free_b) == ESP_OK &&
        free_b < (size_t)prof->max_pcm_bytes + 8192U) {
        (void)lumo_storage_voice_delete(slot);
    }

    FILE *fp = fopen(tmp_path, "wb");
    uint8_t *buf = malloc(VOICE_DL_CHUNK_BYTES);
    if (!fp || !buf) {
        if (fp) fclose(fp);
        free(buf);
        esp_http_client_cleanup(client);
        (void)remove(tmp_path);
        return ESP_ERR_NO_MEM;
    }

    lumo_wav_stream_verifier_t v;
    lumo_wav_verifier_init(&v, prof);
    bool ok = true;
    int rlen;
    while ((rlen = esp_http_client_read(client, (char *)buf, VOICE_DL_CHUNK_BYTES)) > 0) {
        if (!lumo_wav_verifier_feed(&v, buf, (size_t)rlen, NULL, NULL) ||
            fwrite(buf, 1, (size_t)rlen, fp) != (size_t)rlen) {
            ok = false;
            break;
        }
    }
    if (rlen < 0) ok = false;
    fclose(fp);
    free(buf);
    esp_http_client_cleanup(client);

    char actual_sha[65];
    bool sig_ok = lumo_wav_verifier_finish(&v, expected_sha, actual_sha);
    if (!ok || !sig_ok) {
        ESP_LOGE(TAG, "Voice slot %s SHA/WAV verification failed (id=%d)",
                 lumo_storage_voice_slot_key(slot), vid);
        (void)remove(tmp_path);
        return ESP_FAIL;
    }
    return lumo_storage_voice_commit_tmp(slot, actual_sha);
}

esp_err_t lumo_http_v2_sync_voices(const lumo_hub_config_t *cfg,
                                   lumo_voice_sync_ack_cb_t ack_cb,
                                   void *ack_ctx)
{
    if (!lumo_uplink_is_online() || !cfg || !cfg->has_secret) return ESP_ERR_INVALID_STATE;
    const char *path = "/api/v2/device/voice-messages";
    char url[256], empty_sha[65];
    lumo_hmac_sha256_bytes((const uint8_t *)"", 0, empty_sha);
    lumo_hmac_headers_t hdrs;
    if (!lumo_http_v2_build_url(cfg->backend_base_url, path, url, sizeof(url)) ||
        !lumo_http_v2_sign_request(cfg, "GET", path, empty_sha, &hdrs)) {
        return ESP_FAIL;
    }

    esp_http_client_config_t hcfg = {
        .url = url,
        .method = HTTP_METHOD_GET,
        .timeout_ms = 10000,
        .crt_bundle_attach = (strncmp(url, "https://", 8) == 0) ? esp_crt_bundle_attach : NULL,
        .user_agent = "ESP32/LUMO-Hub-v2",
    };
    esp_http_client_handle_t client = esp_http_client_init(&hcfg);
    if (!client) return ESP_ERR_NO_MEM;
    lumo_http_v2_apply_hmac(client, &hdrs);
    if (esp_http_client_open(client, 0) != ESP_OK || esp_http_client_fetch_headers(client) < 0) {
        esp_http_client_cleanup(client);
        return ESP_FAIL;
    }
    int status = esp_http_client_get_status_code(client);
    if (status == 401) (void)lumo_time_force_resync(cfg->backend_base_url);
    if (status != 200) {
        esp_http_client_cleanup(client);
        return ESP_FAIL;
    }

    const size_t capacity = 4096;
    char *json_buf = malloc(capacity);
    if (!json_buf) { esp_http_client_cleanup(client); return ESP_ERR_NO_MEM; }
    size_t used = 0;
    int rlen = 0;
    while (used < capacity - 1 && (rlen = esp_http_client_read(client, json_buf + used, (int)(capacity - 1 - used))) > 0) {
        used += (size_t)rlen;
    }
    json_buf[used] = '\0';
    esp_http_client_cleanup(client);

    if (rlen < 0 || used == capacity - 1) { free(json_buf); return ESP_FAIL; }
    cJSON *arr = cJSON_Parse(json_buf);
    free(json_buf);
    if (!cJSON_IsArray(arr)) { cJSON_Delete(arr); return ESP_FAIL; }

    bool present[LUMO_VOICE_SLOT_COUNT] = {false};
    cJSON *item = NULL;
    cJSON_ArrayForEach(item, arr) {
        const cJSON *id_j = cJSON_GetObjectItemCaseSensitive(item, "id");
        const cJSON *key_j = cJSON_GetObjectItemCaseSensitive(item, "slot_key");
        const cJSON *sha_j = cJSON_GetObjectItemCaseSensitive(item, "sha256");
        if (!cJSON_IsNumber(id_j) || !cJSON_IsString(key_j) || !cJSON_IsString(sha_j)) continue;
        lumo_voice_slot_t slot = lumo_storage_voice_slot_from_key(key_j->valuestring);
        if (slot == LUMO_VOICE_SLOT_INVALID) continue;
        present[(int)slot] = true;
        if (lumo_storage_voice_has_sha(slot, sha_j->valuestring)) continue;
        if (download_and_verify_slot(cfg, id_j->valueint, slot, sha_j->valuestring) == ESP_OK) {
            ESP_LOGI(TAG, "Synced voice slot %s (id=%d)", key_j->valuestring, id_j->valueint);
            if (ack_cb) ack_cb(id_j->valueint, sha_j->valuestring, ack_ctx);
        }
    }
    cJSON_Delete(arr);

    for (int s = 0; s < LUMO_VOICE_SLOT_COUNT; s++) {
        if (!present[s]) (void)lumo_storage_voice_delete((lumo_voice_slot_t)s);
    }
    return ESP_OK;
}
