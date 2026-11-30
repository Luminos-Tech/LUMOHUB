#pragma once

#include <stdbool.h>
#include <stdint.h>

#include "esp_err.h"
#include "net/lumo_uplink.h"

#ifdef __cplusplus
extern "C" {
#endif

esp_err_t lumo_uplink_start_supervisor(void);
bool lumo_uplink_is_online(void);
bool lumo_lte_is_connected(void);
lumo_uplink_type_t lumo_uplink_get_active(void);
uint32_t lumo_uplink_get_heartbeat_ms(void);
int lumo_uplink_get_rssi_dbm(void);

#ifdef __cplusplus
}
#endif
