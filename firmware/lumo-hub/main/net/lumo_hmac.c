#include "lumo_hmac.h"

#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef ESP_PLATFORM
#include "esp_random.h"
#include "mbedtls/md.h"
#else
#include <time.h>
#endif

static int hex_nibble(char c)
{
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

void lumo_hmac_bytes_to_hex(const uint8_t *in, size_t len, char *out_hex)
{
    static const char hex[] = "0123456789abcdef";
    for (size_t i = 0; i < len; i++) {
        out_hex[i * 2] = hex[(in[i] >> 4) & 0x0F];
        out_hex[i * 2 + 1] = hex[in[i] & 0x0F];
    }
    out_hex[len * 2] = '\0';
}

bool lumo_hmac_hex_to_bytes(const char *hex, uint8_t *out, size_t out_len)
{
    if (hex == NULL || out == NULL || strlen(hex) != out_len * 2U) return false;
    for (size_t i = 0; i < out_len; i++) {
        int hi = hex_nibble(hex[i * 2]);
        int lo = hex_nibble(hex[i * 2 + 1]);
        if (hi < 0 || lo < 0) return false;
        out[i] = (uint8_t)((hi << 4) | lo);
    }
    return true;
}

bool lumo_hmac_ct_equal(const char *a, const char *b, size_t len)
{
    if (a == NULL || b == NULL) return false;
    uint8_t diff = 0;
    for (size_t i = 0; i < len; i++) {
        uint8_t ca = (uint8_t)a[i];
        uint8_t cb = (uint8_t)b[i];
        ca |= (uint8_t)(0x20U & (uint8_t)-(int)((uint8_t)(ca - 'A') < 26U));
        cb |= (uint8_t)(0x20U & (uint8_t)-(int)((uint8_t)(cb - 'A') < 26U));
        diff |= (uint8_t)(ca ^ cb);
    }
    return diff == 0;
}

#ifndef ESP_PLATFORM
static const uint32_t k_sha256[64] = {
    0x428a2f98U,0x71374491U,0xb5c0fbcfU,0xe9b5dba5U,0x3956c25bU,0x59f111f1U,0x923f82a4U,0xab1c5ed5U,
    0xd807aa98U,0x12835b01U,0x243185beU,0x550c7dc3U,0x72be5d74U,0x80deb1feU,0x9bdc06a7U,0xc19bf174U,
    0xe49b69c1U,0xefbe4786U,0x0fc19dc6U,0x240ca1ccU,0x2de92c6fU,0x4a7484aaU,0x5cb0a9dcU,0x76f988daU,
    0x983e5152U,0xa831c66dU,0xb00327c8U,0xbf597fc7U,0xc6e00bf3U,0xd5a79147U,0x06ca6351U,0x14292967U,
    0x27b70a85U,0x2e1b2138U,0x4d2c6dfcU,0x53380d13U,0x650a7354U,0x766a0abbU,0x81c2c92eU,0x92722c85U,
    0xa2bfe8a1U,0xa81a664bU,0xc24b8b70U,0xc76c51a3U,0xd192e819U,0xd6990624U,0xf40e3585U,0x106aa070U,
    0x19a4c116U,0x1e376c08U,0x2748774cU,0x34b0bcb5U,0x391c0cb3U,0x4ed8aa4aU,0x5b9cca4fU,0x682e6ff3U,
    0x748f82eeU,0x78a5636fU,0x84c87814U,0x8cc70208U,0x90befffaU,0xa4506cebU,0xbef9a3f7U,0xc67178f2U
};
#define ROR32(x, n) (((x) >> (n)) | ((x) << (32U - (n))))
static void sha256_transform(lumo_sha256_ctx_t *ctx, const uint8_t block[64])
{
    uint32_t m[64], a, b, c, d, e, f, g, h, t1, t2;
    for (int i = 0; i < 16; i++) {
        m[i] = ((uint32_t)block[i*4] << 24) | ((uint32_t)block[i*4+1] << 16) |
               ((uint32_t)block[i*4+2] << 8) | (uint32_t)block[i*4+3];
    }
    for (int i = 16; i < 64; i++) {
        uint32_t s0 = ROR32(m[i-15], 7) ^ ROR32(m[i-15], 18) ^ (m[i-15] >> 3);
        uint32_t s1 = ROR32(m[i-2], 17) ^ ROR32(m[i-2], 19) ^ (m[i-2] >> 10);
        m[i] = m[i-16] + s0 + m[i-7] + s1;
    }
    a=ctx->state[0]; b=ctx->state[1]; c=ctx->state[2]; d=ctx->state[3];
    e=ctx->state[4]; f=ctx->state[5]; g=ctx->state[6]; h=ctx->state[7];
    for (int i = 0; i < 64; i++) {
        uint32_t S1 = ROR32(e, 6) ^ ROR32(e, 11) ^ ROR32(e, 25);
        uint32_t ch = (e & f) ^ ((~e) & g);
        t1 = h + S1 + ch + k_sha256[i] + m[i];
        uint32_t S0 = ROR32(a, 2) ^ ROR32(a, 13) ^ ROR32(a, 22);
        uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
        t2 = S0 + maj;
        h = g; g = f; f = e; e = d + t1; d = c; c = b; b = a; a = t1 + t2;
    }
    ctx->state[0]+=a; ctx->state[1]+=b; ctx->state[2]+=c; ctx->state[3]+=d;
    ctx->state[4]+=e; ctx->state[5]+=f; ctx->state[6]+=g; ctx->state[7]+=h;
}
#endif

void lumo_sha256_init(lumo_sha256_ctx_t *ctx)
{
#ifdef ESP_PLATFORM
    mbedtls_sha256_init(&ctx->mbed_ctx);
    if (mbedtls_sha256_starts(&ctx->mbed_ctx, 0) != 0) {
        mbedtls_sha256_free(&ctx->mbed_ctx);
        mbedtls_sha256_init(&ctx->mbed_ctx);
    }
#else
    static const uint32_t iv[8] = {
        0x6a09e667U,0xbb67ae85U,0x3c6ef372U,0xa54ff53aU,
        0x510e527fU,0x9b05688cU,0x1f83d9abU,0x5be0cd19U
    };
    memcpy(ctx->state, iv, sizeof(iv));
    ctx->bitlen = 0;
    ctx->buflen = 0;
#endif
}

void lumo_sha256_update(lumo_sha256_ctx_t *ctx, const uint8_t *data, size_t len)
{
    if (len == 0 || data == NULL) return;
#ifdef ESP_PLATFORM
    (void)mbedtls_sha256_update(&ctx->mbed_ctx, data, len);
#else
    for (size_t i = 0; i < len; i++) {
        ctx->buf[ctx->buflen++] = data[i];
        if (ctx->buflen == 64U) {
            sha256_transform(ctx, ctx->buf);
            ctx->bitlen += 512ULL;
            ctx->buflen = 0;
        }
    }
#endif
}

void lumo_sha256_finish_bytes(lumo_sha256_ctx_t *ctx, uint8_t out_hash[32])
{
#ifdef ESP_PLATFORM
    if (mbedtls_sha256_finish(&ctx->mbed_ctx, out_hash) != 0) {
        memset(out_hash, 0, 32);
    }
    mbedtls_sha256_free(&ctx->mbed_ctx);
#else
    size_t i = ctx->buflen;
    if (ctx->buflen < 56U) {
        ctx->buf[i++] = 0x80;
        while (i < 56U) ctx->buf[i++] = 0x00;
    } else {
        ctx->buf[i++] = 0x80;
        while (i < 64U) ctx->buf[i++] = 0x00;
        sha256_transform(ctx, ctx->buf);
        memset(ctx->buf, 0, 56U);
    }
    ctx->bitlen += (uint64_t)ctx->buflen * 8ULL;
    for (int j = 0; j < 8; j++) ctx->buf[63 - j] = (uint8_t)(ctx->bitlen >> (j * 8));
    sha256_transform(ctx, ctx->buf);
    for (int j = 0; j < 8; j++) {
        out_hash[j*4] = (uint8_t)(ctx->state[j] >> 24);
        out_hash[j*4+1] = (uint8_t)(ctx->state[j] >> 16);
        out_hash[j*4+2] = (uint8_t)(ctx->state[j] >> 8);
        out_hash[j*4+3] = (uint8_t)(ctx->state[j]);
    }
#endif
}

void lumo_sha256_finish_hex(lumo_sha256_ctx_t *ctx, char out_hex[65])
{
    uint8_t digest[32];
    lumo_sha256_finish_bytes(ctx, digest);
    lumo_hmac_bytes_to_hex(digest, 32, out_hex);
}

void lumo_hmac_sha256_bytes(const uint8_t *data, size_t len, char out_hex[65])
{
    lumo_sha256_ctx_t ctx;
    lumo_sha256_init(&ctx);
    lumo_sha256_update(&ctx, data, len);
    lumo_sha256_finish_hex(&ctx, out_hex);
}

bool lumo_hmac_sha256_file(const char *path, char out_hex[65], size_t *out_size)
{
    if (path == NULL || out_hex == NULL) return false;
    FILE *fp = fopen(path, "rb");
    if (fp == NULL) return false;
    lumo_sha256_ctx_t ctx;
    lumo_sha256_init(&ctx);
    uint8_t buf[1024];
    size_t total = 0, n;
    while ((n = fread(buf, 1, sizeof(buf), fp)) > 0) {
        lumo_sha256_update(&ctx, buf, n);
        total += n;
    }
    bool io_err = ferror(fp) != 0;
    fclose(fp);
    if (io_err) {
        uint8_t dummy[32];
        lumo_sha256_finish_bytes(&ctx, dummy);
        return false;
    }
    lumo_sha256_finish_hex(&ctx, out_hex);
    if (out_size) *out_size = total;
    return true;
}

void lumo_hmac_compute(const uint8_t secret[32],
                       const uint8_t *msg,
                       size_t msg_len,
                       uint8_t out_mac[32])
{
#ifdef ESP_PLATFORM
    const mbedtls_md_info_t *info = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
    if (!info || mbedtls_md_hmac(info, secret, 32, msg, msg_len, out_mac) != 0) {
        memset(out_mac, 0, 32);
    }
#else
    uint8_t ipad[64], opad[64], inner[32];
    for (int i = 0; i < 64; i++) {
        uint8_t k = (i < 32) ? secret[i] : 0U;
        ipad[i] = (uint8_t)(k ^ 0x36U);
        opad[i] = (uint8_t)(k ^ 0x5CU);
    }
    lumo_sha256_ctx_t ctx;
    lumo_sha256_init(&ctx);
    lumo_sha256_update(&ctx, ipad, 64);
    lumo_sha256_update(&ctx, msg, msg_len);
    lumo_sha256_finish_bytes(&ctx, inner);

    lumo_sha256_init(&ctx);
    lumo_sha256_update(&ctx, opad, 64);
    lumo_sha256_update(&ctx, inner, 32);
    lumo_sha256_finish_bytes(&ctx, out_mac);
#endif
}

static void fill_random_bytes(uint8_t *buf, size_t len)
{
#ifdef ESP_PLATFORM
    esp_fill_random(buf, len);
#else
    static uint32_t s_seed = 0;
    if (s_seed == 0) s_seed = (uint32_t)time(NULL) ^ 0xA55A1337U;
    for (size_t i = 0; i < len; i++) {
        s_seed = s_seed * 1664525U + 1013904223U;
        buf[i] = (uint8_t)(s_seed >> 24);
    }
#endif
}

void lumo_hmac_generate_nonce(char out_nonce[33])
{
    uint8_t raw[16];
    fill_random_bytes(raw, sizeof(raw));
    lumo_hmac_bytes_to_hex(raw, sizeof(raw), out_nonce);
}

void lumo_hmac_generate_uuid_v4(char out_uuid[37])
{
    uint8_t b[16];
    fill_random_bytes(b, sizeof(b));
    b[6] = (uint8_t)((b[6] & 0x0FU) | 0x40U);
    b[8] = (uint8_t)((b[8] & 0x3FU) | 0x80U);
    snprintf(out_uuid, 37,
             "%02x%02x%02x%02x-%02x%02x-%02x%02x-%02x%02x-%02x%02x%02x%02x%02x%02x",
             b[0],b[1],b[2],b[3],b[4],b[5],b[6],b[7],
             b[8],b[9],b[10],b[11],b[12],b[13],b[14],b[15]);
}

bool lumo_hmac_sign_with_body_hash(const uint8_t secret[32],
                                   const char *serial,
                                   const char *method,
                                   const char *path,
                                   int64_t timestamp,
                                   const char *nonce,
                                   const char body_sha256_hex[65],
                                   lumo_hmac_headers_t *out_headers)
{
    if (!secret || !serial || !method || !path || !nonce || !body_sha256_hex || !out_headers) {
        return false;
    }
    char method_up[16];
    size_t mlen = strlen(method);
    if (mlen == 0 || mlen >= sizeof(method_up)) return false;
    for (size_t i = 0; i < mlen; i++) method_up[i] = (char)toupper((unsigned char)method[i]);
    method_up[mlen] = '\0';

    snprintf(out_headers->serial, sizeof(out_headers->serial), "%s", serial);
    snprintf(out_headers->timestamp, sizeof(out_headers->timestamp), "%lld", (long long)timestamp);
    snprintf(out_headers->nonce, sizeof(out_headers->nonce), "%s", nonce);

    char canonical[512];
    int clen = snprintf(canonical, sizeof(canonical), "%s\n%s\n%s\n%s\n%s",
                        method_up, path, out_headers->timestamp, out_headers->nonce, body_sha256_hex);
    if (clen <= 0 || (size_t)clen >= sizeof(canonical)) return false;

    uint8_t mac[32];
    lumo_hmac_compute(secret, (const uint8_t *)canonical, (size_t)clen, mac);
    lumo_hmac_bytes_to_hex(mac, sizeof(mac), out_headers->signature);
    return true;
}

bool lumo_hmac_sign_bytes(const uint8_t secret[32],
                          const char *serial,
                          const char *method,
                          const char *path,
                          int64_t timestamp,
                          const char *nonce,
                          const uint8_t *body,
                          size_t body_len,
                          lumo_hmac_headers_t *out_headers)
{
    char body_hex[65];
    lumo_hmac_sha256_bytes(body ? body : (const uint8_t *)"", body ? body_len : 0, body_hex);
    return lumo_hmac_sign_with_body_hash(secret, serial, method, path, timestamp, nonce, body_hex, out_headers);
}

bool lumo_hmac_format_crlf_headers(const lumo_hmac_headers_t *h, char *buf, size_t buf_len)
{
    if (!h || !buf || buf_len == 0) return false;
    int n = snprintf(buf, buf_len,
                     "X-Device-Serial: %s\r\nX-Timestamp: %s\r\nX-Nonce: %s\r\nX-Signature: %s\r\n",
                     h->serial, h->timestamp, h->nonce, h->signature);
    return n > 0 && (size_t)n < buf_len;
}
