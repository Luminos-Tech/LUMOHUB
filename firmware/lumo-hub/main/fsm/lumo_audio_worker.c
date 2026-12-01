#include "lumo_audio_worker.h"

#include <stdatomic.h>
#include <stdio.h>
#include <string.h>

#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/task.h"

#include "audio/audio_player.h"
#include "hw/lumo_hw.h"
#include "net/lumo_http_v2.h"
#include "net/lumo_lte_pppos.h"
#include "net/lumo_time.h"
#include "net/lumo_wav_verify.h"
#include "net/lumo_ws_v2.h"
#include "ota/lumo_ota.h"
#include "storage/lumo_storage.h"
#include "wifi/wifi_manager.h"

static const char *TAG = "AUDIO_WORKER";

static lumo_hub_config_t *s_cfg = NULL;
static _Atomic(lumo_hub_mode_t) *s_mode = NULL;
static QueueHandle_t s_audio_q = NULL;
static QueueHandle_t s_network_q = NULL;
static atomic_uint s_audio_generation;
static atomic_bool s_upload_pending;

#define LUMO_UPLOAD_WAV_PATH "/littlefs/tmp/voice-upload.wav"

typedef struct {
    lumo_audio_job_t job;
    unsigned generation;
} audio_request_t;

static bool request_is_current(const void *context)
{
    const audio_request_t *request = context;
    return request->generation == atomic_load(&s_audio_generation);
}
static TaskHandle_t s_sync_task = NULL;
static uint32_t s_last_greet_yyyymmdd = 0;
static lumo_ota_request_t s_ota_req;
static volatile bool s_ota_pending = false;

void lumo_audio_worker_on_ota_update(const char *url, const char *version, const char *sha256, void *ctx)
{
    (void)ctx;
    if (s_ota_pending || !url || !version || !s_sync_task) return;
    memset(&s_ota_req, 0, sizeof(s_ota_req));
    snprintf(s_ota_req.url, sizeof(s_ota_req.url), "%s", url);
    snprintf(s_ota_req.target_version, sizeof(s_ota_req.target_version), "%s", version);
    snprintf(s_ota_req.expected_sha256, sizeof(s_ota_req.expected_sha256), "%s", sha256 ? sha256 : "");
    s_ota_pending = true;
    xTaskNotifyGive(s_sync_task);
}

bool lumo_audio_worker_is_quiet_now(void)
{
    uint16_t hhmm_min = 0;
    if (!s_cfg || !lumo_time_local_hhmm(&hhmm_min, NULL)) return false;
    lumo_hub_config_t settings;
    lumo_config_snapshot(s_cfg, &settings);
    return lumo_is_quiet_hours_active(
        settings.quiet_hours_enabled, settings.quiet_start_min, settings.quiet_end_min, hhmm_min);
}

static void play_verified_slot(const char *slot_key, uint8_t vol)
{
    lumo_voice_slot_t slot = lumo_storage_voice_slot_from_key(slot_key);
    if (slot == LUMO_VOICE_SLOT_INVALID) return;
    char wav_path[128], sha[65];
    if (!lumo_storage_voice_path(slot, wav_path, sizeof(wav_path)) ||
        !lumo_storage_voice_read_sha(slot, sha) ||
        !lumo_wav_verify_file_sha256(wav_path, sha, NULL)) {
        ESP_LOGW(TAG, "Slot %s unavailable or SHA mismatch", slot_key);
        return;
    }
    (void)audio_play_volume(wav_path, vol);
}

static void audio_worker_task(void *arg)
{
    (void)arg;
    audio_request_t request;
    for (;;) {
        if (xQueueReceive(s_audio_q, &request, portMAX_DELAY) != pdTRUE) continue;
        if (!request_is_current(&request)) continue;
        lumo_audio_job_t job = request.job;
        lumo_hub_config_t settings;
        lumo_config_snapshot(s_cfg, &settings);

        if (job.kind == AUDIO_JOB_PLAY_FILE) {
            (void)audio_play_volume(job.arg, job.volume);
        } else if (job.kind == AUDIO_JOB_PLAY_SLOT) {
            play_verified_slot(job.arg, job.volume);
        } else if (job.kind == AUDIO_JOB_CHECKIN_GREET) {
            (void)audio_play_volume(LUMO_SYS_WAV_BEEP, job.volume);
            uint32_t today = 0;
            if (request_is_current(&request) && lumo_time_local_hhmm(NULL, &today) && today != s_last_greet_yyyymmdd &&
                !lumo_audio_worker_is_quiet_now()) {
                s_last_greet_yyyymmdd = today;
                if (lumo_storage_voice_exists(LUMO_VOICE_SLOT_GREETING)) {
                    play_verified_slot("greeting", job.volume);
                } else {
                    (void)audio_play_volume(LUMO_SYS_WAV_HELLO, job.volume);
                }
            }
        } else if (job.kind == AUDIO_JOB_SELF_TEST) {
            lumo_hw_set_led(LUMO_LED_SELF_TEST, settings.led_brightness);
            (void)audio_play_volume(LUMO_SYS_WAV_BEEP, job.volume);
        }

        if (s_mode && *s_mode == LUMO_MODE_IDLE) {
            lumo_hw_set_led(lumo_uplink_is_online() ? LUMO_LED_IDLE : LUMO_LED_OFFLINE_AMBER,
                            settings.led_brightness);
        }
    }
}

static void network_audio_task(void *arg)
{
    (void)arg;
    audio_request_t request;
    for (;;) {
        if (xQueueReceive(s_network_q, &request, portMAX_DELAY) != pdTRUE) continue;
        const lumo_audio_job_t *job = &request.job;
        if (job->kind == AUDIO_JOB_SPEAK_URL) {
            (void)lumo_http_v2_play_stream(s_cfg, job->arg, job->volume, job->sha256,
                                          request_is_current, &request);
            continue;
        }

        esp_err_t result = lumo_http_v2_post_audio(s_cfg, job->arg, request_is_current, &request);
        (void)remove(job->arg);
        atomic_store(&s_upload_pending, false);
        if (result == ESP_OK) {
            lumo_ws_v2_kick_queue_drain();
        } else if (request_is_current(&request)) {
            request.job.kind = AUDIO_JOB_PLAY_FILE;
            snprintf(request.job.arg, sizeof(request.job.arg), "%s", LUMO_SYS_WAV_OFF);
            (void)xQueueSend(s_audio_q, &request, 0);
        }
    }
}

static void voice_sync_ack_cb(int vid, const char *sha256_hex, void *ctx)
{
    (void)ctx;
    (void)lumo_ws_v2_send_voice_sync_ack(vid, sha256_hex);
}

static void http_sync_task(void *arg)
{
    (void)arg;
    for (;;) {
        (void)ulTaskNotifyTake(pdTRUE, pdMS_TO_TICKS(300000));
        if (s_ota_pending) {
            bool idle = s_mode && *s_mode == LUMO_MODE_IDLE;
            if (idle) {
                esp_err_t oerr = lumo_ota_perform_https_update(s_cfg, &s_ota_req, true);
                ESP_LOGW(TAG, "OTA attempt finished: %s", esp_err_to_name(oerr));
                s_ota_pending = false;
            } else {
                ESP_LOGI(TAG, "OTA deferred until hub returns to IDLE");
            }
        }
        if (lumo_uplink_is_online() && s_cfg->has_secret && lumo_ws_v2_is_ready()) {
            (void)lumo_http_v2_sync_voices(s_cfg, voice_sync_ack_cb, NULL);
        }
    }
}

esp_err_t lumo_audio_worker_start(lumo_hub_config_t *cfg, _Atomic(lumo_hub_mode_t) *mode_ptr)
{
    s_cfg = cfg;
    s_mode = mode_ptr;
    s_audio_q = xQueueCreate(4, sizeof(audio_request_t));
    s_network_q = xQueueCreate(2, sizeof(audio_request_t));
    if (!s_audio_q || !s_network_q) return ESP_ERR_NO_MEM;
    (void)remove(LUMO_UPLOAD_WAV_PATH);
    if (xTaskCreatePinnedToCore(audio_worker_task, "i2s_audio_tx", 8192, NULL, 16, NULL, 1) != pdPASS ||
        xTaskCreatePinnedToCore(network_audio_task, "http_audio", 8192, NULL, 5, NULL, 0) != pdPASS ||
        xTaskCreatePinnedToCore(http_sync_task, "http_sync_task", 8192, NULL, 5, &s_sync_task, 0) != pdPASS) {
        return ESP_ERR_NO_MEM;
    }
    return ESP_OK;
}

void lumo_audio_worker_enqueue(const lumo_audio_job_t *job, bool interrupt_current)
{
    if (!s_audio_q || !job) return;
    if (interrupt_current) lumo_audio_worker_stop_all();
    audio_request_t request = {.job = *job, .generation = atomic_load(&s_audio_generation)};
    if (job->kind == AUDIO_JOB_SPEAK_URL) {
        (void)xQueueSend(s_network_q, &request, 0);
    } else if (job->kind == AUDIO_JOB_UPLOAD_AI) {
        if (atomic_exchange(&s_upload_pending, true)) {
            (void)remove(job->arg);
            return;
        }
        if (rename(job->arg, LUMO_UPLOAD_WAV_PATH) != 0) {
            (void)remove(job->arg);
            atomic_store(&s_upload_pending, false);
            return;
        }
        snprintf(request.job.arg, sizeof(request.job.arg), "%s", LUMO_UPLOAD_WAV_PATH);
        if (xQueueSend(s_network_q, &request, 0) != pdTRUE) {
            (void)remove(LUMO_UPLOAD_WAV_PATH);
            atomic_store(&s_upload_pending, false);
        }
    } else {
        (void)xQueueSend(s_audio_q, &request, 0);
    }
}

void lumo_audio_worker_stop_all(void)
{
    atomic_fetch_add(&s_audio_generation, 1);
    if (s_audio_q) xQueueReset(s_audio_q);
    (void)audio_stop();
}

void lumo_audio_worker_trigger_sync(void)
{
    if (s_sync_task) xTaskNotifyGive(s_sync_task);
}
