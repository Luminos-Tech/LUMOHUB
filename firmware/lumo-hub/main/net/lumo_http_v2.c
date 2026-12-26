#include "lumo_http_v2.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

#include "sdkconfig.h"
#include "cJSON.h"
#include "esp_crt_bundle.h"
#include "esp_http_client.h"
#include "esp_log.h"

#include "audio/audio_player.h"
#include "net/lumo_hmac.h"
#include "net/lumo_lte_pppos.h"
#include "net/lumo_time.h"
#include "net/lumo_uplink.h"
#include "net/lumo_wav_verify.h"

static const char *TAG = "HTTP_V2";
#define MAX_AUDIO_UPLOAD_BYTES (1024U * 1024U)
#define HTTP_CHUNK_BYTES       4096U
#define VERIFY_TMP_WAV_PATH    "/littlefs/tmp/stream_verify.wav"

bool lumo_http_v2_build_url(const char *base_url, const char *path, char *out, size_t out_len)
{
    if (!base_url || !path || path[0] != '/' || path[1] == '/' ||
        !lumo_net_url_is_allowed(base_url, LUMO_STRICT_TLS_ENABLED)) {
        return false;
    }
    size_t blen = strlen(base_url);
    while (blen > 0 && base_url[blen - 1] == '/') blen--;
    int n = snprintf(out, out_len, "%.*s%s", (int)blen, base_url, path);
    return n > 0 && (size_t)n < out_len;
}

void lumo_http_v2_apply_hmac(esp_http_client_handle_t client, const lumo_hmac_headers_t *h)
{
    esp_http_client_set_header(client, "X-Device-Serial", h->serial);
    esp_http_client_set_header(client, "X-Timestamp", h->timestamp);
    esp_http_client_set_header(client, "X-Nonce", h->nonce);
    esp_http_client_set_header(client, "X-Signature", h->signature);
}

bool lumo_http_v2_sign_request(const lumo_hub_config_t *cfg,
                               const char *method,
                               const char *path,
                               const char *body_sha256_hex,
                               lumo_hmac_headers_t *out)
{
    if (!cfg || !cfg->has_secret || !lumo_time_ensure_synced(cfg->backend_base_url, 1500)) {
        return false;
    }
    char nonce[33];
    lumo_hmac_generate_nonce(nonce);
    return lumo_hmac_sign_with_body_hash(
        cfg->device_secret, cfg->serial_code, method, path,
        lumo_time_now_unix(), nonce, body_sha256_hex, out);
}

/* Exactly one network producer owns the stream buffer; the I2S task owns playback. */
static esp_err_t play_wav_response(esp_http_client_handle_t client, FILE *file, uint8_t *buffer,
                                   unsigned volume, lumo_audio_request_active_cb_t active,
                                   const void *context)
{
    lumo_wav_stream_verifier_t verifier;
    lumo_wav_verifier_init(&verifier, NULL);
    bool started = false, valid = true;
    while (active(context)) {
        int length = client ? esp_http_client_read(client, (char *)buffer, HTTP_CHUNK_BYTES)
                            : (int)fread(buffer, 1, HTTP_CHUNK_BYTES, file);
        if (length <= 0) {
            valid = length == 0 && (client || !ferror(file));
            break;
        }
        const uint8_t *pcm = NULL;
        size_t pcm_len = 0;
        valid = active(context) && lumo_wav_verifier_feed(&verifier, buffer, (size_t)length, &pcm, &pcm_len);
        if (!valid) break;
        if (verifier.header_parsed && !started) {
            if (audio_stream_begin(verifier.info.sample_rate, volume) != ESP_OK) {
                lumo_wav_verifier_abort(&verifier);
                return ESP_FAIL;
            }
            started = true;
        }
        if (started && (!active(context) || (pcm_len > 0 && audio_stream_push(pcm, pcm_len) != ESP_OK))) {
            valid = false;
            break;
        }
    }
    if (!started) {
        lumo_wav_verifier_abort(&verifier);
        return ESP_FAIL;
    }
    valid = valid && active(context) && lumo_wav_verifier_finish(&verifier, NULL, NULL);
    esp_err_t playback = audio_stream_end(!valid);
    return valid ? playback : ESP_FAIL;
}

esp_err_t lumo_http_v2_post_audio(const lumo_hub_config_t *cfg, const char *wav_path,
                                 lumo_audio_request_active_cb_t active, const void *context)
{
    if (!active(context) || !lumo_uplink_is_online() || !cfg || !cfg->has_secret || !wav_path) return ESP_ERR_INVALID_STATE;
    char body_sha[65];
    size_t file_size = 0;
    if (!lumo_hmac_sha256_file(wav_path, body_sha, &file_size) ||
        file_size <= 44U || file_size > MAX_AUDIO_UPLOAD_BYTES) {
        ESP_LOGE(TAG, "Invalid WAV upload file: %s (%u bytes)", wav_path, (unsigned)file_size);
        return ESP_ERR_INVALID_SIZE;
    }

    const char *path = "/api/v2/lumo/audio";
    char url[256];
    lumo_hmac_headers_t hdrs;
    if (!lumo_http_v2_build_url(cfg->backend_base_url, path, url, sizeof(url)) ||
        !lumo_http_v2_sign_request(cfg, "POST", path, body_sha, &hdrs)) {
        return ESP_ERR_INVALID_STATE;
    }

    FILE *fp = fopen(wav_path, "rb");
    if (fp == NULL) return ESP_ERR_NOT_FOUND;

    esp_http_client_config_t hcfg = {
        .url = url,
        .method = HTTP_METHOD_POST,
        .timeout_ms = 60000,
        .crt_bundle_attach = (strncmp(url, "https://", 8) == 0) ? esp_crt_bundle_attach : NULL,
        .disable_auto_redirect = true,
        .buffer_size = HTTP_CHUNK_BYTES,
        .buffer_size_tx = 2048,
        .user_agent = "ESP32/LUMO-Hub-v2",
    };
    esp_http_client_handle_t client = esp_http_client_init(&hcfg);
    if (!client) { fclose(fp); return ESP_ERR_NO_MEM; }

    lumo_http_v2_apply_hmac(client, &hdrs);
    esp_http_client_set_header(client, "Content-Type", "audio/wav");
    esp_http_client_set_header(client, "Accept", "audio/wav");

    uint8_t *buf = malloc(HTTP_CHUNK_BYTES);
    if (esp_http_client_open(client, (int)file_size) != ESP_OK || !buf) {
        free(buf);
        fclose(fp);
        esp_http_client_cleanup(client);
        return ESP_FAIL;
    }

    size_t n;
    bool upload_ok = true;
    while (active(context) && (n = fread(buf, 1, HTTP_CHUNK_BYTES, fp)) > 0) {
        size_t sent = 0;
        while (sent < n) {
            int wr = esp_http_client_write(client, (const char *)(buf + sent), (int)(n - sent));
            if (wr <= 0) {
                upload_ok = false;
                break;
            }
            sent += (size_t)wr;
        }
        if (!upload_ok) break;
    }
    upload_ok = upload_ok && !ferror(fp);
    fclose(fp);

    if (!active(context) || !upload_ok || esp_http_client_fetch_headers(client) < 0) {
        free(buf);
        esp_http_client_cleanup(client);
        return ESP_FAIL;
    }

    int status = esp_http_client_get_status_code(client);
    if (status == 401) (void)lumo_time_force_resync(cfg->backend_base_url);
    if (status != 200) {
        ESP_LOGE(TAG, "POST /api/v2/lumo/audio rejected: HTTP %d", status);
        free(buf);
        esp_http_client_cleanup(client);
        return ESP_FAIL;
    }

    esp_err_t playback = play_wav_response(client, NULL, buf, cfg->speaker_volume, active, context);
    free(buf);
    esp_http_client_cleanup(client);
    return playback;
}

esp_err_t lumo_http_v2_play_stream(const lumo_hub_config_t *cfg, const char *audio_path,
                                  unsigned volume_percent, const char *expected_sha256_or_null,
                                  lumo_audio_request_active_cb_t active, const void *context)
{
    if (!active(context) || !lumo_uplink_is_online() || !cfg || !cfg->has_secret || !audio_path) return ESP_ERR_INVALID_STATE;
    char url[320], empty_sha[65];
    lumo_hmac_sha256_bytes((const uint8_t *)"", 0, empty_sha);
    lumo_hmac_headers_t hdrs;
    if (!lumo_http_v2_build_url(cfg->backend_base_url, audio_path, url, sizeof(url)) ||
        !lumo_http_v2_sign_request(cfg, "GET", audio_path, empty_sha, &hdrs)) {
        return ESP_FAIL;
    }

    esp_http_client_config_t hcfg = {
        .url = url,
        .method = HTTP_METHOD_GET,
        .timeout_ms = 20000,
        .crt_bundle_attach = (strncmp(url, "https://", 8) == 0) ? esp_crt_bundle_attach : NULL,
        .disable_auto_redirect = true,
        .buffer_size = HTTP_CHUNK_BYTES,
        .user_agent = "ESP32/LUMO-Hub-v2",
    };
    esp_http_client_handle_t client = esp_http_client_init(&hcfg);
    if (!client) return ESP_ERR_NO_MEM;
    lumo_http_v2_apply_hmac(client, &hdrs);
    esp_http_client_set_header(client, "Accept", "audio/wav");

    if (esp_http_client_open(client, 0) != ESP_OK || esp_http_client_fetch_headers(client) < 0) {
        esp_http_client_cleanup(client);
        return ESP_FAIL;
    }
    int status = esp_http_client_get_status_code(client);
    if (status == 401) (void)lumo_time_force_resync(cfg->backend_base_url);
    if (status != 200) { esp_http_client_cleanup(client); return ESP_FAIL; }

    uint8_t *buf = malloc(HTTP_CHUNK_BYTES);
    if (!buf) { esp_http_client_cleanup(client); return ESP_ERR_NO_MEM; }

    if (!expected_sha256_or_null || !expected_sha256_or_null[0]) {
        esp_err_t playback = play_wav_response(client, NULL, buf, volume_percent, active, context);
        free(buf);
        esp_http_client_cleanup(client);
        return playback;
    }

    int64_t content_len = esp_http_client_get_content_length(client);
    size_t total_b = 0, free_b = 0;
    size_t min_free = (content_len > 0) ? ((size_t)content_len + 4096U) : 65536U;
    if (content_len > (int64_t)(2880000U + 44U) ||
        (lumo_storage_get_space(&total_b, &free_b) == ESP_OK && free_b < min_free)) {
        ESP_LOGW(TAG, "Insufficient LittleFS space for verified TTS stream (%u free)", (unsigned)free_b);
        free(buf);
        esp_http_client_cleanup(client);
        return ESP_ERR_NO_MEM;
    }

    FILE *file = fopen(VERIFY_TMP_WAV_PATH, "wb+");
    esp_err_t result = ESP_FAIL;
    if (file) {
        lumo_wav_stream_verifier_t verifier;
        lumo_wav_verifier_init(&verifier, NULL);
        bool finished = false;
        while (active(context)) {
            int length = esp_http_client_read(client, (char *)buf, HTTP_CHUNK_BYTES);
            if (length <= 0) {
                finished = true;
                if (length == 0 && lumo_wav_verifier_finish(&verifier, expected_sha256_or_null, NULL) &&
                    fflush(file) == 0 && fseek(file, 0, SEEK_SET) == 0) {
                    result = play_wav_response(NULL, file, buf, volume_percent, active, context);
                }
                break;
            }
            const uint8_t *pcm;
            size_t pcm_len;
            if (!lumo_wav_verifier_feed(&verifier, buf, (size_t)length, &pcm, &pcm_len) ||
                fwrite(buf, 1, (size_t)length, file) != (size_t)length) break;
        }
        if (!finished) lumo_wav_verifier_abort(&verifier);
        fclose(file);
        (void)remove(VERIFY_TMP_WAV_PATH);
    }
    free(buf);
    esp_http_client_cleanup(client);
    return result;
}

esp_err_t lumo_http_v2_post_telemetry(const lumo_hub_config_t *cfg, const char *json_body)
{
    if (!lumo_uplink_is_online() || !cfg || !cfg->has_secret || !json_body) return ESP_ERR_INVALID_STATE;
    const char *path = "/api/v2/lumo/telemetry";
    size_t blen = strlen(json_body);
    char url[256], body_sha[65];
    lumo_hmac_sha256_bytes((const uint8_t *)json_body, blen, body_sha);
    lumo_hmac_headers_t hdrs;
    if (!lumo_http_v2_build_url(cfg->backend_base_url, path, url, sizeof(url)) ||
        !lumo_http_v2_sign_request(cfg, "POST", path, body_sha, &hdrs)) {
        return ESP_FAIL;
    }

    esp_http_client_config_t hcfg = {
        .url = url,
        .method = HTTP_METHOD_POST,
        .timeout_ms = 8000,
        .crt_bundle_attach = (strncmp(url, "https://", 8) == 0) ? esp_crt_bundle_attach : NULL,
        .disable_auto_redirect = true,
        .user_agent = "ESP32/LUMO-Hub-v2",
    };
    esp_http_client_handle_t client = esp_http_client_init(&hcfg);
    if (!client) return ESP_ERR_NO_MEM;
    lumo_http_v2_apply_hmac(client, &hdrs);
    esp_http_client_set_header(client, "Content-Type", "application/json");
    esp_http_client_set_post_field(client, json_body, (int)blen);
    esp_err_t err = esp_http_client_perform(client);
    int status = esp_http_client_get_status_code(client);
    esp_http_client_cleanup(client);
    if (status == 401) (void)lumo_time_force_resync(cfg->backend_base_url);
    return (err == ESP_OK && status == 200) ? ESP_OK : ESP_FAIL;
}
