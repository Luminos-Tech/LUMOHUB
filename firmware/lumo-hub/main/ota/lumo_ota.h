#pragma once

#include <stdbool.h>

#include "esp_err.h"
#include "net/lumo_config_store.h"
#include "ota/lumo_ota_policy.h"

#ifdef __cplusplus
extern "C" {
#endif

bool lumo_ota_boot_check(void);
void lumo_ota_reject_failed_boot(void);
void lumo_ota_tick_health(bool storage_ok, bool hw_ok, bool ble_ok, bool net_ok);
esp_err_t lumo_ota_perform_https_update(const lumo_hub_config_t *cfg,
                                        const lumo_ota_request_t *req,
                                        bool hub_is_idle);

#ifdef __cplusplus
}
#endif
