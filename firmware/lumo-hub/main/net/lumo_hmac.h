#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef ESP_PLATFORM
#include "mbedtls/sha256.h"
#endif

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    char serial[33];
    char timestamp[16];
    char nonce[33];
    char signature[65];
} lumo_hmac_headers_t;

typedef struct {
#ifdef ESP_PLATFORM
    mbedtls_sha256_context mbed_ctx;
#else
    uint32_t state[8];
    uint64_t bitlen;
    uint8_t buf[64];
    size_t buflen;
#endif
} lumo_sha256_ctx_t;

void lumo_sha256_init(lumo_sha256_ctx_t *ctx);
void lumo_sha256_update(lumo_sha256_ctx_t *ctx, const uint8_t *data, size_t len);
void lumo_sha256_finish_bytes(lumo_sha256_ctx_t *ctx, uint8_t out_hash[32]);
void lumo_sha256_finish_hex(lumo_sha256_ctx_t *ctx, char out_hex[65]);

void lumo_hmac_bytes_to_hex(const uint8_t *in, size_t len, char *out_hex);
bool lumo_hmac_hex_to_bytes(const char *hex, uint8_t *out, size_t out_len);
bool lumo_hmac_ct_equal(const char *a, const char *b, size_t len);

void lumo_hmac_sha256_bytes(const uint8_t *data, size_t len, char out_hex[65]);
bool lumo_hmac_sha256_file(const char *path, char out_hex[65], size_t *out_size);

void lumo_hmac_generate_nonce(char out_nonce[33]);
void lumo_hmac_generate_uuid_v4(char out_uuid[37]);

void lumo_hmac_compute(const uint8_t secret[32],
                       const uint8_t *msg,
                       size_t msg_len,
                       uint8_t out_mac[32]);

bool lumo_hmac_sign_with_body_hash(const uint8_t secret[32],
                                   const char *serial,
                                   const char *method,
                                   const char *path,
                                   int64_t timestamp,
                                   const char *nonce,
                                   const char body_sha256_hex[65],
                                   lumo_hmac_headers_t *out_headers);

bool lumo_hmac_sign_bytes(const uint8_t secret[32],
                          const char *serial,
                          const char *method,
                          const char *path,
                          int64_t timestamp,
                          const char *nonce,
                          const uint8_t *body,
                          size_t body_len,
                          lumo_hmac_headers_t *out_headers);

bool lumo_hmac_format_crlf_headers(const lumo_hmac_headers_t *h, char *buf, size_t buf_len);

#ifdef __cplusplus
}
#endif
