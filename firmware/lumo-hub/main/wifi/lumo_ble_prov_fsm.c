#include "lumo_ble_prov_fsm.h"

#include <stdio.h>
#include <string.h>

#include "net/lumo_config_store.h"

static lumo_prov_action_t enter_portal_fallback(lumo_ble_prov_fsm_t *fsm)
{
    fsm->state = LUMO_PROV_STATE_PORTAL_FALLBACK;
    return LUMO_PROV_ACT_START_PORTAL_FALLBACK;
}

void lumo_ble_prov_fsm_init(lumo_ble_prov_fsm_t *fsm, uint32_t timeout_ms)
{
    if (fsm == NULL) return;
    memset(fsm, 0, sizeof(*fsm));
    fsm->state = LUMO_PROV_STATE_IDLE;
    fsm->timeout_ms = timeout_ms;
}

bool lumo_ble_prov_validate_pop(const char *pop)
{
    return lumo_claim_pin_is_valid(pop);
}

void lumo_ble_prov_format_service_name(const uint8_t bt_mac[6], char out[16])
{
    if (out == NULL) return;
    if (bt_mac == NULL) {
        snprintf(out, 16, "PROV_LUMO_0000");
        return;
    }
    snprintf(out, 16, "PROV_LUMO_%02X%02X", bt_mac[4], bt_mac[5]);
}

const char *lumo_prov_state_str(lumo_prov_state_t st)
{
    switch (st) {
    case LUMO_PROV_STATE_IDLE:            return "IDLE";
    case LUMO_PROV_STATE_BLE_SEC1_ADV:    return "BLE_SEC1_ADV";
    case LUMO_PROV_STATE_BLE_SEC1_AUTH_OK: return "BLE_SEC1_AUTH_OK";
    case LUMO_PROV_STATE_WIFI_CONNECTING: return "WIFI_CONNECTING";
    case LUMO_PROV_STATE_STA_READY:       return "STA_READY";
    case LUMO_PROV_STATE_PORTAL_FALLBACK: return "PORTAL_FALLBACK";
    default:                              return "UNKNOWN";
    }
}

lumo_prov_action_t lumo_ble_prov_fsm_start(lumo_ble_prov_fsm_t *fsm,
                                           bool ble_enabled,
                                           const char *pop_claim_pin,
                                           uint64_t now_ms)
{
    if (fsm == NULL) return LUMO_PROV_ACT_START_PORTAL_FALLBACK;
    uint32_t timeout_ms = fsm->timeout_ms;
    lumo_ble_prov_fsm_init(fsm, timeout_ms);

    if (!ble_enabled || !lumo_ble_prov_validate_pop(pop_claim_pin)) {
        return enter_portal_fallback(fsm);
    }

    fsm->state = LUMO_PROV_STATE_BLE_SEC1_ADV;
    fsm->started_ms = now_ms;
    return LUMO_PROV_ACT_START_BLE_SEC1;
}

lumo_prov_action_t lumo_ble_prov_fsm_step(lumo_ble_prov_fsm_t *fsm,
                                          lumo_prov_event_t ev,
                                          uint64_t now_ms)
{
    if (fsm == NULL) return LUMO_PROV_ACT_NONE;
    if (fsm->state == LUMO_PROV_STATE_STA_READY) {
        return LUMO_PROV_ACT_NONE;
    }

    switch (ev) {
    case LUMO_PROV_EV_BLE_CONNECTED:
        fsm->ble_client_connected = true;
        return LUMO_PROV_ACT_NONE;

    case LUMO_PROV_EV_SEC1_AUTH_OK:
        fsm->auth_fail_count = 0;
        if (fsm->state == LUMO_PROV_STATE_BLE_SEC1_ADV ||
            fsm->state == LUMO_PROV_STATE_BLE_SEC1_AUTH_OK) {
            fsm->state = LUMO_PROV_STATE_BLE_SEC1_AUTH_OK;
        }
        return LUMO_PROV_ACT_NONE;

    case LUMO_PROV_EV_SEC1_AUTH_FAIL:
        if (fsm->auth_fail_count < UINT8_MAX) {
            fsm->auth_fail_count++;
        }
        if (fsm->auth_fail_count >= LUMO_PROV_MAX_AUTH_FAILS) {
            fsm->auth_fail_count = 0;
            fsm->state = LUMO_PROV_STATE_BLE_SEC1_ADV;
            return LUMO_PROV_ACT_RESET_PROV_SM;
        }
        if (fsm->state == LUMO_PROV_STATE_BLE_SEC1_AUTH_OK) {
            fsm->state = LUMO_PROV_STATE_BLE_SEC1_ADV;
        }
        return LUMO_PROV_ACT_NONE;

    case LUMO_PROV_EV_CRED_RECV:
        if (fsm->state == LUMO_PROV_STATE_BLE_SEC1_ADV ||
            fsm->state == LUMO_PROV_STATE_BLE_SEC1_AUTH_OK) {
            fsm->state = LUMO_PROV_STATE_WIFI_CONNECTING;
            fsm->cred_succeeded = false;
        }
        return LUMO_PROV_ACT_NONE;

    case LUMO_PROV_EV_CRED_SUCCESS:
        if (fsm->state == LUMO_PROV_STATE_WIFI_CONNECTING) {
            fsm->cred_succeeded = true;
        }
        return LUMO_PROV_ACT_NONE;

    case LUMO_PROV_EV_CRED_FAIL:
        if (fsm->cred_fail_count < UINT8_MAX) {
            fsm->cred_fail_count++;
        }
        fsm->cred_succeeded = false;
        if (fsm->cred_fail_count < LUMO_PROV_MAX_CRED_FAILS) {
            fsm->state = LUMO_PROV_STATE_BLE_SEC1_ADV;
            return LUMO_PROV_ACT_RESET_PROV_SM;
        }
        return enter_portal_fallback(fsm);

    case LUMO_PROV_EV_PROV_END:
        if (fsm->cred_succeeded) {
            fsm->state = LUMO_PROV_STATE_STA_READY;
            return LUMO_PROV_ACT_HANDOFF_STA;
        }
        if (fsm->state != LUMO_PROV_STATE_PORTAL_FALLBACK) {
            return enter_portal_fallback(fsm);
        }
        return LUMO_PROV_ACT_NONE;

    case LUMO_PROV_EV_STA_GOT_IP:
        if (fsm->state == LUMO_PROV_STATE_WIFI_CONNECTING ||
            fsm->state == LUMO_PROV_STATE_PORTAL_FALLBACK) {
            fsm->state = LUMO_PROV_STATE_STA_READY;
            return LUMO_PROV_ACT_HANDOFF_STA;
        }
        return LUMO_PROV_ACT_NONE;

    case LUMO_PROV_EV_TICK:
        if ((fsm->state == LUMO_PROV_STATE_BLE_SEC1_ADV ||
             fsm->state == LUMO_PROV_STATE_BLE_SEC1_AUTH_OK) &&
            fsm->timeout_ms > 0U &&
            now_ms >= fsm->started_ms &&
            (now_ms - fsm->started_ms) >= (uint64_t)fsm->timeout_ms) {
            return enter_portal_fallback(fsm);
        }
        return LUMO_PROV_ACT_NONE;

    case LUMO_PROV_EV_FORCE_PORTAL:
        return enter_portal_fallback(fsm);

    case LUMO_PROV_EV_START:
    default:
        return LUMO_PROV_ACT_NONE;
    }
}
