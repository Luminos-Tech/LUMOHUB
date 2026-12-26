#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#include "net/lumo_hmac.h"
#include "storage/lumo_storage.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    uint32_t sample_rate;
    uint16_t num_channels;
    uint16_t bits_per_sample;
    uint32_t data_size;
} lumo_wav_header_info_t;

typedef struct {
    uint8_t header[44];
    size_t header_len;
    bool header_parsed;
    bool enforce_profile;
    const lumo_storage_profile_t *profile;
    lumo_wav_header_info_t info;
    uint32_t pcm_received;
    lumo_sha256_ctx_t sha_ctx;
    bool failed;
    bool finished;
} lumo_wav_stream_verifier_t;

bool lumo_wav_parse_44(const uint8_t hdr[44], lumo_wav_header_info_t *out);

void lumo_wav_verifier_init(lumo_wav_stream_verifier_t *v,
                            const lumo_storage_profile_t *profile_or_null);
bool lumo_wav_verifier_feed(lumo_wav_stream_verifier_t *v,
                            const uint8_t *chunk,
                            size_t len,
                            const uint8_t **out_pcm_ptr,
                            size_t *out_pcm_len);
bool lumo_wav_verifier_finish(lumo_wav_stream_verifier_t *v,
                              const char *expected_sha_hex_or_null,
                              char out_sha_hex[65]);
void lumo_wav_verifier_abort(lumo_wav_stream_verifier_t *v);

bool lumo_wav_verify_file_sha256(const char *wav_path,
                                 const char *expected_sha_hex,
                                 lumo_wav_header_info_t *out_info);

#ifdef __cplusplus
}
#endif
