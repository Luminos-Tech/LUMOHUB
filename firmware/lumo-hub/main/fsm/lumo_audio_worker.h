#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "esp_err.h"
#include "button/lumo_gesture.h"
#include "net/lumo_config_store.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
    AUDIO_JOB_PLAY_FILE = 1,
    AUDIO_JOB_PLAY_SLOT,
    AUDIO_JOB_CHECKIN_GREET,
    AUDIO_JOB_SPEAK_URL,
    AUDIO_JOB_UPLOAD_AI,
    AUDIO_JOB_SELF_TEST,
} lumo_audio_job_kind_t;

typedef struct {
    lumo_audio_job_kind_t kind;
    char arg[224];
    char sha256[65];
    uint8_t volume;
} lumo_audio_job_t;

esp_err_t lumo_audio_worker_start(lumo_hub_config_t *cfg, _Atomic(lumo_hub_mode_t) *mode_ptr);
void lumo_audio_worker_enqueue(const lumo_audio_job_t *job, bool interrupt_current);
void lumo_audio_worker_stop_all(void);
void lumo_audio_worker_trigger_sync(void);
bool lumo_audio_worker_has_pending_ota(void);
bool lumo_audio_worker_is_quiet_now(void);
/* ws "ota_update" handler: runs OTA on the sync task only while Hub is IDLE. */
void lumo_audio_worker_on_ota_update(const char *url, const char *version, const char *sha256, void *ctx);

#ifdef __cplusplus
}
#endif
