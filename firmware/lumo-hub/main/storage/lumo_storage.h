#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef ESP_PLATFORM
#include "esp_err.h"
#else
typedef int esp_err_t;
#ifndef ESP_OK
#define ESP_OK 0
#define ESP_FAIL -1
#define ESP_ERR_INVALID_ARG 0x102
#define ESP_ERR_INVALID_STATE 0x103
#define ESP_ERR_NOT_FOUND 0x105
#endif
#endif

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_STORAGE_MOUNT_PATH      "/littlefs"
#define LUMO_STORAGE_PARTITION_LABEL "storage"
#define LUMO_VOICE_SLOT_COUNT        4

#define LUMO_SYS_WAV_BEEP            "/littlefs/beep.wav"
#define LUMO_SYS_WAV_CHECK_LIFE      "/littlefs/checkLife.wav"
#define LUMO_SYS_WAV_HELLO           "/littlefs/LumoHello.wav"
#define LUMO_SYS_WAV_OFF             "/littlefs/off.wav"
#define LUMO_SYS_WAV_RISK            "/littlefs/risk.wav"
#define LUMO_TMP_RECORD_WAV_PATH     "/littlefs/tmp/record.wav"
#define LUMO_EVENT_QUEUE_PATH        "/littlefs/event_queue.bin"

#define LUMO_PROFILE_PROD_MIN_BYTES  (6U * 1024U * 1024U)
#define LUMO_DEV_4MB_MAX_RATE_HZ     16000U
#define LUMO_DEV_4MB_MAX_SEC         15U
#define LUMO_DEV_4MB_MAX_PCM_BYTES   (LUMO_DEV_4MB_MAX_RATE_HZ * 2U * LUMO_DEV_4MB_MAX_SEC)
#define LUMO_PROD_16MB_MAX_RATE_HZ   24000U
#define LUMO_PROD_16MB_MAX_SEC       30U
#define LUMO_PROD_16MB_MAX_PCM_BYTES (LUMO_PROD_16MB_MAX_RATE_HZ * 2U * LUMO_PROD_16MB_MAX_SEC)

typedef enum {
    LUMO_VOICE_SLOT_INVALID  = -1,
    LUMO_VOICE_SLOT_GREETING = 0,
    LUMO_VOICE_SLOT_HEALTH   = 1,
    LUMO_VOICE_SLOT_CHECKIN  = 2,
    LUMO_VOICE_SLOT_MEDICINE = 3,
} lumo_voice_slot_t;

typedef struct {
    bool is_prod_16mb;
    size_t partition_bytes;
    const char *codec_name;
    const char *audio_capability;
    uint32_t max_sample_rate;
    uint32_t max_duration_sec;
    uint32_t max_pcm_bytes;
} lumo_storage_profile_t;

void lumo_storage_profile_for_size(size_t partition_bytes, lumo_storage_profile_t *out);
lumo_voice_slot_t lumo_storage_voice_slot_from_key(const char *slot_key);
const char *lumo_storage_voice_slot_key(lumo_voice_slot_t slot);

bool lumo_storage_voice_path(lumo_voice_slot_t slot, char *out, size_t out_len);
bool lumo_storage_voice_sha_path(lumo_voice_slot_t slot, char *out, size_t out_len);
bool lumo_storage_voice_tmp_path(lumo_voice_slot_t slot, char *out, size_t out_len);

bool lumo_storage_validate_voice_params(const lumo_storage_profile_t *profile,
                                        uint32_t sample_rate,
                                        uint32_t pcm_bytes);

/* Host tests can override the root directory (defaults to LUMO_STORAGE_MOUNT_PATH). */
void lumo_storage_set_root_for_test(const char *root_dir);
const char *lumo_storage_root_dir(void);

esp_err_t lumo_storage_init(void);
const lumo_storage_profile_t *lumo_storage_get_profile(void);
esp_err_t lumo_storage_get_space(size_t *total_bytes, size_t *free_bytes);

bool lumo_storage_voice_exists(lumo_voice_slot_t slot);
bool lumo_storage_voice_read_sha(lumo_voice_slot_t slot, char out_sha[65]);
bool lumo_storage_voice_has_sha(lumo_voice_slot_t slot, const char *expected_sha_hex);
esp_err_t lumo_storage_voice_commit_tmp(lumo_voice_slot_t slot, const char *sha256_hex);
esp_err_t lumo_storage_voice_delete(lumo_voice_slot_t slot);

#ifdef __cplusplus
}
#endif
