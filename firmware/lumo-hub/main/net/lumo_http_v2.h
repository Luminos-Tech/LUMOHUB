#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "esp_err.h"
#include "net/lumo_config_store.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef void (*lumo_voice_sync_ack_cb_t)(int voice_message_id, const char *sha256_hex, void *ctx);

esp_err_t lumo_http_v2_post_audio(const lumo_hub_config_t *cfg, const char *wav_path);

/* Plays verified 44-byte WAV from /api/v2/device/tts/{job_id} or /stream.
 * When expected_sha256_or_null is provided, downloads to tmp and verifies SHA-256 BEFORE playing. */
esp_err_t lumo_http_v2_play_stream(const lumo_hub_config_t *cfg,
                                   const char *audio_path,
                                   unsigned volume_percent,
                                   const char *expected_sha256_or_null);

esp_err_t lumo_http_v2_sync_voices(const lumo_hub_config_t *cfg,
                                   lumo_voice_sync_ack_cb_t ack_cb,
                                   void *ack_ctx);

esp_err_t lumo_http_v2_post_telemetry(const lumo_hub_config_t *cfg, const char *json_body);

#ifdef __cplusplus
}
#endif
