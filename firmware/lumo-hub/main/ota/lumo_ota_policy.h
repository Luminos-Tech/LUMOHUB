#pragma once

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_OTA_VERIFY_WINDOW_MS 180000U
#define LUMO_OTA_MIN_SOAK_MS      30000U

typedef struct {
    uint16_t major, minor, patch;
    bool prerelease;
} lumo_semver_t;

typedef struct {
    char url[256];
    char target_version[32];
    char expected_sha256[65];
} lumo_ota_request_t;

typedef enum {
    LUMO_OTA_WAIT = 0,
    LUMO_OTA_CONFIRM_VALID,
    LUMO_OTA_ROLLBACK,
} lumo_ota_decision_t;

typedef struct {
    bool pending_verify;
    uint64_t boot_ms;
    uint32_t verify_window_ms;
} lumo_ota_health_t;

bool lumo_semver_parse(const char *str, lumo_semver_t *out);
bool lumo_semver_is_newer(const char *current, const char *target);
bool lumo_ota_url_host_allowed(const char *ota_url, const char *backend_base_url);
bool lumo_ota_validate_request(const lumo_ota_request_t *req,
                               const char *current_version,
                               bool strict_tls,
                               bool hub_is_idle);

void lumo_ota_health_init(lumo_ota_health_t *h, bool pending_verify, uint64_t boot_ms, uint32_t verify_window_ms);
lumo_ota_decision_t lumo_ota_health_evaluate(lumo_ota_health_t *h,
                                             bool storage_ok, bool hw_ok, bool ble_ok, bool net_ok,
                                             uint64_t now_ms);
void lumo_ota_health_mark_confirmed(lumo_ota_health_t *h);

#ifdef __cplusplus
}
#endif
