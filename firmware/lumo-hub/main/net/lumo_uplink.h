/**
 * @file lumo_uplink.h
 * @brief Host-testable Wi-Fi <-> 4G LTE failover FSM, heartbeat cadence, and Strict TLS checks.
 */
#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef ESP_PLATFORM
#include "sdkconfig.h"
#endif

#ifdef __cplusplus
extern "C" {
#endif

#ifdef CONFIG_LUMO_PROD_STRICT_TLS
#define LUMO_STRICT_TLS_ENABLED true
#else
#define LUMO_STRICT_TLS_ENABLED false
#endif

#define LUMO_HEARTBEAT_WIFI_MS      60000U
#define LUMO_HEARTBEAT_LTE_MS       120000U
#define LUMO_LTE_FAILOVER_GRACE_MS  15000U
#define LUMO_WIFI_RECOVER_HOLD_MS   10000U

typedef enum {
    LUMO_UPLINK_NONE = 0,
    LUMO_UPLINK_WIFI,
    LUMO_UPLINK_LTE_4G,
} lumo_uplink_type_t;

typedef enum {
    LUMO_UPLINK_ACT_NONE = 0,
    LUMO_UPLINK_ACT_START_LTE,
    LUMO_UPLINK_ACT_STOP_LTE,
    LUMO_UPLINK_ACT_SWITCH_TO_WIFI,
    LUMO_UPLINK_ACT_SWITCH_TO_LTE,
} lumo_uplink_action_t;

typedef struct {
    bool lte_enabled;
    bool lte_requested;
    lumo_uplink_type_t active;
    bool has_wifi_down_since;
    uint64_t wifi_down_since_ms;
    bool has_wifi_up_since;
    uint64_t wifi_up_since_ms;
} lumo_uplink_fsm_t;

void lumo_uplink_fsm_init(lumo_uplink_fsm_t *fsm, bool lte_enabled);
lumo_uplink_action_t lumo_uplink_fsm_step(lumo_uplink_fsm_t *fsm,
                                          bool wifi_up,
                                          bool lte_up,
                                          uint64_t now_ms);

uint32_t lumo_uplink_heartbeat_interval_ms(lumo_uplink_type_t type);
const char *lumo_uplink_connection_type_str(lumo_uplink_type_t type);
int lumo_lte_csq_to_dbm(int csq);

bool lumo_net_is_https_url(const char *url);
bool lumo_net_url_is_allowed(const char *base_url, bool strict_tls);
bool lumo_net_ws_url_is_allowed(const char *ws_url, bool strict_tls);

#ifdef __cplusplus
}
#endif
