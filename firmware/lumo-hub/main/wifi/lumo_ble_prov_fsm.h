#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_PROV_MAX_CRED_FAILS   3U
#define LUMO_PROV_MAX_AUTH_FAILS   5U
#define LUMO_PROV_DEFAULT_TIMEOUT_MS 180000U

typedef enum {
    LUMO_PROV_STATE_IDLE = 0,
    LUMO_PROV_STATE_BLE_SEC1_ADV,
    LUMO_PROV_STATE_BLE_SEC1_AUTH_OK,
    LUMO_PROV_STATE_WIFI_CONNECTING,
    LUMO_PROV_STATE_STA_READY,
    LUMO_PROV_STATE_PORTAL_FALLBACK,
} lumo_prov_state_t;

typedef enum {
    LUMO_PROV_EV_START = 0,
    LUMO_PROV_EV_BLE_CONNECTED,
    LUMO_PROV_EV_SEC1_AUTH_OK,
    LUMO_PROV_EV_SEC1_AUTH_FAIL,
    LUMO_PROV_EV_CRED_RECV,
    LUMO_PROV_EV_CRED_SUCCESS,
    LUMO_PROV_EV_CRED_FAIL,
    LUMO_PROV_EV_PROV_END,
    LUMO_PROV_EV_TICK,
    LUMO_PROV_EV_FORCE_PORTAL,
    LUMO_PROV_EV_STA_GOT_IP,
} lumo_prov_event_t;

typedef enum {
    LUMO_PROV_ACT_NONE = 0,
    LUMO_PROV_ACT_START_BLE_SEC1,
    LUMO_PROV_ACT_RESET_PROV_SM,
    LUMO_PROV_ACT_HANDOFF_STA,
    LUMO_PROV_ACT_START_PORTAL_FALLBACK,
} lumo_prov_action_t;

typedef struct {
    lumo_prov_state_t state;
    uint64_t started_ms;
    uint32_t timeout_ms;
    uint8_t cred_fail_count;
    uint8_t auth_fail_count;
    bool cred_succeeded;
    bool ble_client_connected;
} lumo_ble_prov_fsm_t;

void lumo_ble_prov_fsm_init(lumo_ble_prov_fsm_t *fsm, uint32_t timeout_ms);
lumo_prov_action_t lumo_ble_prov_fsm_start(lumo_ble_prov_fsm_t *fsm,
                                           bool ble_enabled,
                                           const char *pop_claim_pin,
                                           uint64_t now_ms);
lumo_prov_action_t lumo_ble_prov_fsm_step(lumo_ble_prov_fsm_t *fsm,
                                          lumo_prov_event_t ev,
                                          uint64_t now_ms);

bool lumo_ble_prov_validate_pop(const char *pop);
void lumo_ble_prov_format_service_name(const uint8_t bt_mac[6], char out[16]);
const char *lumo_prov_state_str(lumo_prov_state_t st);

#ifdef __cplusplus
}
#endif
