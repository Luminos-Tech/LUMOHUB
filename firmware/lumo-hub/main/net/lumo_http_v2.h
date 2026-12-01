#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "esp_err.h"
#include "net/lumo_config_store.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef void (*lumo_voice_sync_ack_cb_t)(int voice_message_id, const char *sha256_hex, void *ctx);

typedef bool (*lumo_audio_request_active_cb_t)(const void *context);

esp_err_t lumo_http_v2_post_audio(const lumo_hub_config_t *cfg, const char *wav_path,
                                 lumo_audio_request_active_cb_t active, const void *context);

/* A response with an expected SHA-256 is verified in full before playback. */
esp_err_t lumo_http_v2_play_stream(const lumo_hub_config_t *cfg, const char *audio_path,
                                  unsigned volume_percent, const char *expected_sha256_or_null,
                                  lumo_audio_request_active_cb_t active, const void *context);

esp_err_t lumo_http_v2_sync_voices(const lumo_hub_config_t *cfg,
                                   lumo_voice_sync_ack_cb_t ack_cb,
                                   void *ack_ctx);

esp_err_t lumo_http_v2_post_telemetry(const lumo_hub_config_t *cfg, const char *json_body);

#ifdef __cplusplus
}
#endif
