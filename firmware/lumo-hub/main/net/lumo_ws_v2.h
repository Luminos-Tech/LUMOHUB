#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "esp_err.h"
#include "net/lumo_config_store.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    void (*on_sync_config)(const lumo_hub_config_t *new_cfg, void *ctx);
    void (*on_play_voice_slot)(const char *slot_key, uint8_t volume, void *ctx);
    void (*on_speak)(const char *job_id, const char *audio_path, uint8_t volume, const char *sha256_or_null, void *ctx);
    void (*on_clear_alarm)(void *ctx);
    void (*on_sync_voices)(void *ctx);
    void (*on_self_test)(void *ctx);
    void (*on_ota_update)(const char *url, const char *version, const char *sha256, void *ctx);
    void *ctx;
} lumo_ws_v2_callbacks_t;

esp_err_t lumo_ws_v2_start(lumo_hub_config_t *cfg, const lumo_ws_v2_callbacks_t *callbacks);
bool lumo_ws_v2_is_ready(void);
bool lumo_ws_v2_send_voice_sync_ack(int voice_message_id, const char *sha256_hex);
void lumo_ws_v2_kick_queue_drain(void);

#ifdef __cplusplus
}
#endif
