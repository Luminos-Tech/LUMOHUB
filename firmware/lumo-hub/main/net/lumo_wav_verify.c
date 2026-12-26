#include "lumo_wav_verify.h"

#include <stdio.h>
#include <string.h>

static uint16_t read_le16(const uint8_t *p)
{
    return (uint16_t)p[0] | ((uint16_t)p[1] << 8);
}

static uint32_t read_le32(const uint8_t *p)
{
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

bool lumo_wav_parse_44(const uint8_t hdr[44], lumo_wav_header_info_t *out)
{
    if (hdr == NULL || out == NULL) return false;
    if (memcmp(hdr, "RIFF", 4) != 0 || memcmp(hdr + 8, "WAVE", 4) != 0 ||
        memcmp(hdr + 12, "fmt ", 4) != 0 || memcmp(hdr + 36, "data", 4) != 0) {
        return false;
    }
    uint32_t riff_size = read_le32(hdr + 4);
    uint32_t fmt_size = read_le32(hdr + 16);
    uint16_t audio_fmt = read_le16(hdr + 20);
    uint16_t channels = read_le16(hdr + 22);
    uint32_t sample_rate = read_le32(hdr + 24);
    uint32_t byte_rate = read_le32(hdr + 28);
    uint16_t block_align = read_le16(hdr + 32);
    uint16_t bits = read_le16(hdr + 34);
    uint32_t data_size = read_le32(hdr + 40);

    if (fmt_size != 16U || audio_fmt != 1U || channels != 1U || bits != 16U ||
        block_align != 2U || (sample_rate != 16000U && sample_rate != 24000U) ||
        byte_rate != sample_rate * 2U || (data_size % 2U) != 0U ||
        data_size == 0U || data_size > 2880000U || riff_size != data_size + 36U) {
        return false;
    }

    out->sample_rate = sample_rate;
    out->num_channels = channels;
    out->bits_per_sample = bits;
    out->data_size = data_size;
    return true;
}

void lumo_wav_verifier_init(lumo_wav_stream_verifier_t *v,
                            const lumo_storage_profile_t *profile_or_null)
{
    if (v == NULL) return;
    memset(v, 0, sizeof(*v));
    if (profile_or_null != NULL) {
        v->enforce_profile = true;
        v->profile = profile_or_null;
    }
    lumo_sha256_init(&v->sha_ctx);
}

bool lumo_wav_verifier_feed(lumo_wav_stream_verifier_t *v,
                            const uint8_t *chunk,
                            size_t len,
                            const uint8_t **out_pcm_ptr,
                            size_t *out_pcm_len)
{
    if (out_pcm_ptr) *out_pcm_ptr = NULL;
    if (out_pcm_len) *out_pcm_len = 0;
    if (v == NULL || v->failed) return false;
    if (len == 0) return true;
    if (chunk == NULL) {
        v->failed = true;
        return false;
    }

    if (!v->header_parsed) {
        size_t need = 44U - v->header_len;
        size_t copy = (len < need) ? len : need;
        memcpy(v->header + v->header_len, chunk, copy);
        v->header_len += copy;
        chunk += copy;
        len -= copy;

        if (v->header_len < 44U) {
            return true;
        }
        if (!lumo_wav_parse_44(v->header, &v->info)) {
            v->failed = true;
            return false;
        }
        if (v->enforce_profile &&
            !lumo_storage_validate_voice_params(v->profile, v->info.sample_rate, v->info.data_size)) {
            v->failed = true;
            return false;
        }
        v->header_parsed = true;
    }

    if (len > 0) {
        if ((uint64_t)v->pcm_received + (uint64_t)len > (uint64_t)v->info.data_size) {
            v->failed = true;
            return false;
        }
        lumo_sha256_update(&v->sha_ctx, chunk, len);
        v->pcm_received += (uint32_t)len;
        if (out_pcm_ptr) *out_pcm_ptr = chunk;
        if (out_pcm_len) *out_pcm_len = len;
    }
    return true;
}

bool lumo_wav_verifier_finish(lumo_wav_stream_verifier_t *v,
                              const char *expected_sha_hex_or_null,
                              char out_sha_hex[65])
{
    if (v == NULL) return false;
    char actual_hex[65] = {0};
    if (!v->finished) {
        v->finished = true;
        lumo_sha256_finish_hex(&v->sha_ctx, actual_hex);
    }
    if (out_sha_hex != NULL) {
        memcpy(out_sha_hex, actual_hex, 65);
    }
    if (v->failed || !v->header_parsed || v->pcm_received != v->info.data_size) {
        return false;
    }
    if (expected_sha_hex_or_null != NULL && expected_sha_hex_or_null[0] != '\0') {
        if (strlen(expected_sha_hex_or_null) != 64 ||
            !lumo_hmac_ct_equal(actual_hex, expected_sha_hex_or_null, 64)) {
            return false;
        }
    }
    return true;
}

void lumo_wav_verifier_abort(lumo_wav_stream_verifier_t *v)
{
    if (v == NULL) return;
    if (!v->finished) {
        char discard_hex[65];
        v->finished = true;
        lumo_sha256_finish_hex(&v->sha_ctx, discard_hex);
    }
    v->failed = true;
}

bool lumo_wav_verify_file_sha256(const char *wav_path,
                                 const char *expected_sha_hex,
                                 lumo_wav_header_info_t *out_info)
{
    if (wav_path == NULL) return false;
    FILE *fp = fopen(wav_path, "rb");
    if (fp == NULL) return false;

    lumo_wav_stream_verifier_t v;
    lumo_wav_verifier_init(&v, NULL);
    uint8_t buf[1024];
    size_t n;
    bool ok = true;
    while ((n = fread(buf, 1, sizeof(buf), fp)) > 0) {
        if (!lumo_wav_verifier_feed(&v, buf, n, NULL, NULL)) {
            ok = false;
            break;
        }
    }
    if (ferror(fp)) ok = false;
    fclose(fp);

    char actual[65];
    if (!lumo_wav_verifier_finish(&v, expected_sha_hex, actual) || !ok) {
        return false;
    }
    if (out_info != NULL) {
        *out_info = v.info;
    }
    return true;
}
