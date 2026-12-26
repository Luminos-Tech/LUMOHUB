#include "ota/lumo_ota_policy.h"

#include <string.h>

#include "net/lumo_uplink.h"

static bool parse_num(const char **p, uint16_t *out)
{
    if (**p < '0' || **p > '9') return false;
    uint32_t v = 0;
    while (**p >= '0' && **p <= '9') {
        v = v * 10U + (uint32_t)(**p - '0');
        if (v > 65535U) return false;
        (*p)++;
    }
    *out = (uint16_t)v;
    return true;
}

bool lumo_semver_parse(const char *str, lumo_semver_t *out)
{
    if (!str || !out) return false;
    const char *p = str;
    if (!parse_num(&p, &out->major) || *p++ != '.') return false;
    if (!parse_num(&p, &out->minor) || *p++ != '.') return false;
    if (!parse_num(&p, &out->patch)) return false;
    out->prerelease = *p == '-';
    if (*p == '\0') return true;
    if ((*p != '-' && *p != '+') || p[1] == '\0') return false;
    return true;
}

bool lumo_semver_is_newer(const char *current, const char *target)
{
    lumo_semver_t c, t;
    if (!lumo_semver_parse(current, &c) || !lumo_semver_parse(target, &t)) return false;
    if (t.major != c.major) return t.major > c.major;
    if (t.minor != c.minor) return t.minor > c.minor;
    if (t.patch != c.patch) return t.patch > c.patch;
    return c.prerelease && !t.prerelease;
}

static bool sha256_hex_valid(const char *s)
{
    if (!s || strlen(s) != 64U) return false;
    for (size_t i = 0; i < 64U; i++) {
        char c = s[i];
        bool ok = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
        if (!ok) return false;
    }
    return true;
}

static char ascii_lower(char c)
{
    return (c >= 'A' && c <= 'Z') ? (char)(c + ('a' - 'A')) : c;
}

static const char *extract_host(const char *url, size_t *out_len)
{
    if (!url || !out_len) return NULL;
    const char *sep = strstr(url, "://");
    if (!sep) return NULL;
    const char *auth = sep + 3;
    if (*auth == '\0' || *auth == '/') return NULL;
    const char *end = auth;
    while (*end && *end != '/' && *end != '?' && *end != '#') {
        if (*end == '@') return NULL;
        end++;
    }
    const char *host_end = auth;
    while (host_end < end && *host_end != ':') host_end++;
    if (host_end == auth) return NULL;
    *out_len = (size_t)(host_end - auth);
    return auth;
}

bool lumo_ota_url_host_allowed(const char *ota_url, const char *backend_base_url)
{
    size_t ota_len = 0, base_len = 0;
    const char *ota_host = extract_host(ota_url, &ota_len);
    const char *base_host = extract_host(backend_base_url, &base_len);
    if (!ota_host || !base_host || ota_len != base_len) return false;
    for (size_t i = 0; i < ota_len; i++) {
        if (ascii_lower(ota_host[i]) != ascii_lower(base_host[i])) return false;
    }
    return true;
}

bool lumo_ota_validate_request(const lumo_ota_request_t *req,
                               const char *current_version,
                               bool strict_tls,
                               bool hub_is_idle)
{
    if (!req || !hub_is_idle) return false;
    if (!lumo_net_url_is_allowed(req->url, strict_tls)) return false;
    if (!sha256_hex_valid(req->expected_sha256)) return false;
    return lumo_semver_is_newer(current_version, req->target_version);
}

void lumo_ota_health_init(lumo_ota_health_t *h, bool pending_verify, uint64_t boot_ms, uint32_t verify_window_ms)
{
    if (!h) return;
    h->pending_verify = pending_verify;
    h->boot_ms = boot_ms;
    h->verify_window_ms = verify_window_ms ? verify_window_ms : LUMO_OTA_VERIFY_WINDOW_MS;
}

lumo_ota_decision_t lumo_ota_health_evaluate(lumo_ota_health_t *h,
                                             bool storage_ok, bool hw_ok, bool ble_ok, bool net_ok,
                                             uint64_t now_ms)
{
    if (!h || !h->pending_verify) return LUMO_OTA_WAIT;
    if (!storage_ok || !hw_ok) return LUMO_OTA_ROLLBACK;
    if (ble_ok && net_ok && now_ms >= h->boot_ms && (now_ms - h->boot_ms) >= LUMO_OTA_MIN_SOAK_MS) {
        return LUMO_OTA_CONFIRM_VALID;
    }
    if (now_ms >= h->boot_ms && (now_ms - h->boot_ms) >= h->verify_window_ms) return LUMO_OTA_ROLLBACK;
    return LUMO_OTA_WAIT;
}

void lumo_ota_health_mark_confirmed(lumo_ota_health_t *h)
{
    if (h) h->pending_verify = false;
}
