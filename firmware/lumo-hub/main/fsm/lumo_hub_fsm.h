#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "esp_err.h"
#include "net/lumo_config_store.h"
#include "net/lumo_ws_v2.h"

#ifdef __cplusplus
extern "C" {
#endif

esp_err_t lumo_hub_fsm_start(lumo_hub_config_t *cfg, lumo_ws_v2_callbacks_t *out_ws_cbs);
void lumo_hub_fsm_set_provisioning_active(bool active);

#ifdef __cplusplus
}
#endif
