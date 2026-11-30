#include "net/lumo_uplink.h"

#include <string.h>

static bool host_chars_valid(const char *rest)
{
    if (rest == NULL || rest[0] == '\0' || rest[0] == '/') return false;
    for (size_t i = 0; rest[i] != '\0'; i++) {
        unsigned char c = (unsigned char)rest[i];
        if (c <= 0x20U || c == 0x7FU) return false;
    }
    return true;
}

void lumo_uplink_fsm_init(lumo_uplink_fsm_t *fsm, bool lte_enabled)
{
    if (!fsm) return;
    memset(fsm, 0, sizeof(*fsm));
    fsm->lte_enabled = lte_enabled;
    fsm->active = LUMO_UPLINK_NONE;
}

lumo_uplink_action_t lumo_uplink_fsm_step(lumo_uplink_fsm_t *fsm,
                                          bool wifi_up,
                                          bool lte_up,
                                          uint64_t now_ms)
{
    if (!fsm) return LUMO_UPLINK_ACT_NONE;

    if (wifi_up) {
        fsm->has_wifi_down_since = false;
        fsm->wifi_down_since_ms = 0;
        if (fsm->active != LUMO_UPLINK_LTE_4G) {
            fsm->active = LUMO_UPLINK_WIFI;
            fsm->has_wifi_up_since = false;
            if (fsm->lte_requested) {
                fsm->lte_requested = false;
                return LUMO_UPLINK_ACT_STOP_LTE;
            }
            return LUMO_UPLINK_ACT_NONE;
        }
        if (!fsm->has_wifi_up_since) {
            fsm->has_wifi_up_since = true;
            fsm->wifi_up_since_ms = now_ms;
            return LUMO_UPLINK_ACT_NONE;
        }
        if (now_ms >= fsm->wifi_up_since_ms &&
            (now_ms - fsm->wifi_up_since_ms) >= LUMO_WIFI_RECOVER_HOLD_MS) {
            fsm->active = LUMO_UPLINK_WIFI;
            fsm->lte_requested = false;
            fsm->has_wifi_up_since = false;
            return LUMO_UPLINK_ACT_SWITCH_TO_WIFI;
        }
        return LUMO_UPLINK_ACT_NONE;
    }

    fsm->has_wifi_up_since = false;
    fsm->wifi_up_since_ms = 0;

    if (lte_up) {
        if (fsm->active != LUMO_UPLINK_LTE_4G) {
            fsm->active = LUMO_UPLINK_LTE_4G;
            return LUMO_UPLINK_ACT_SWITCH_TO_LTE;
        }
        return LUMO_UPLINK_ACT_NONE;
    }

    fsm->active = LUMO_UPLINK_NONE;
    if (!fsm->lte_enabled || fsm->lte_requested) return LUMO_UPLINK_ACT_NONE;
    if (!fsm->has_wifi_down_since) {
        fsm->has_wifi_down_since = true;
        fsm->wifi_down_since_ms = now_ms;
        return LUMO_UPLINK_ACT_NONE;
    }
    if (now_ms >= fsm->wifi_down_since_ms &&
        (now_ms - fsm->wifi_down_since_ms) >= LUMO_LTE_FAILOVER_GRACE_MS) {
        fsm->lte_requested = true;
        return LUMO_UPLINK_ACT_START_LTE;
    }
    return LUMO_UPLINK_ACT_NONE;
}

uint32_t lumo_uplink_heartbeat_interval_ms(lumo_uplink_type_t type)
{
    return (type == LUMO_UPLINK_LTE_4G) ? LUMO_HEARTBEAT_LTE_MS : LUMO_HEARTBEAT_WIFI_MS;
}

const char *lumo_uplink_connection_type_str(lumo_uplink_type_t type)
{
    return (type == LUMO_UPLINK_LTE_4G) ? "lte_4g" : "wifi";
}

int lumo_lte_csq_to_dbm(int csq)
{
    if (csq < 0 || csq > 31) return -120;
    return -113 + 2 * csq;
}

bool lumo_net_is_https_url(const char *url)
{
    if (!url || strncmp(url, "https://", 8) != 0) return false;
    return host_chars_valid(url + 8);
}

bool lumo_net_url_is_allowed(const char *base_url, bool strict_tls)
{
    if (!base_url) return false;
    if (lumo_net_is_https_url(base_url)) return true;
    if (!strict_tls && strncmp(base_url, "http://", 7) == 0) {
        return host_chars_valid(base_url + 7);
    }
    return false;
}

bool lumo_net_ws_url_is_allowed(const char *ws_url, bool strict_tls)
{
    if (!ws_url) return false;
    if (strncmp(ws_url, "wss://", 6) == 0) return host_chars_valid(ws_url + 6);
    if (!strict_tls && strncmp(ws_url, "ws://", 5) == 0) return host_chars_valid(ws_url + 5);
    return false;
}
