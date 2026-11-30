#pragma once

#include <stdint.h>

#include "net/lumo_config_store.h"
#include "wifi/lumo_ble_prov_fsm.h"

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Run BLE Provisioning Security 1 (Curve25519 + PoP = claim_pin) until
 * Wi-Fi STA connects cleanly or fallback to Wi-Fi Captive Portal is triggered.
 */
lumo_prov_state_t lumo_ble_prov_run(const lumo_hub_config_t *cfg, uint32_t timeout_ms);

#ifdef __cplusplus
}
#endif
