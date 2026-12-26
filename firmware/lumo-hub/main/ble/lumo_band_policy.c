/**
 * @file lumo_band_policy.c
 * @brief Pure C11 BLE Whitelist, Bonding SM, Near-field Pair Mode & 0x02/0x03 decoder.
 */
#include "ble/lumo_band_policy.h"

#include <stdio.h>
#include <string.h>

#include "ble/lumo_band_state.h"

const uint8_t LUMO_BAND_SVC_UUID128_LE[16] = {
    0xf0, 0xde, 0xbc, 0x9a, 0x78, 0x56, 0x34, 0x12,
    0x78, 0x56, 0x34, 0x12, 0x78, 0x56, 0x34, 0x12,
};

static uint16_t read_u16_le(const uint8_t *p)
{
    return (uint16_t)p[0] | ((uint16_t)p[1] << 8);
}

static bool name_equals(const char *name, size_t len, const char *lit)
{
    size_t lit_len = strlen(lit);
    return name != NULL && len == lit_len && memcmp(name, lit, lit_len) == 0;
}

bool lumo_band_name_matches(const char *name, size_t len)
{
    return name_equals(name, len, "LUMO-TEST-C3") ||
           name_equals(name, len, "LUMO Band v2") ||
           name_equals(name, len, "LUMO-BAND");
}

bool lumo_band_uuid128_matches(const uint8_t uuid_le[16])
{
    return uuid_le != NULL && memcmp(uuid_le, LUMO_BAND_SVC_UUID128_LE, 16) == 0;
}

void lumo_pair_session_init(lumo_pair_session_t *sess)
{
    if (sess == NULL) return;
    memset(sess, 0, sizeof(*sess));
}

bool lumo_pair_session_start(lumo_pair_session_t *sess,
                             uint64_t now_ms,
                             uint32_t duration_ms,
                             int free_slot_idx)
{
    if (sess == NULL || free_slot_idx < 0 || free_slot_idx >= (int)LUMO_BAND_MAX_SLOTS) {
        return false;
    }
    uint32_t dur = (duration_ms > 0U) ? duration_ms : LUMO_PAIR_DEFAULT_DURATION_MS;
    sess->active = true;
    sess->started_ms = now_ms;
    sess->deadline_ms = now_ms + (uint64_t)dur;
    sess->suggested_slot = (uint8_t)(free_slot_idx + 1);
    return true;
}

void lumo_pair_session_stop(lumo_pair_session_t *sess)
{
    if (sess == NULL) return;
    sess->active = false;
}

bool lumo_pair_session_is_active(lumo_pair_session_t *sess, uint64_t now_ms)
{
    if (sess == NULL || !sess->active) return false;
    if (now_ms >= sess->deadline_ms) {
        sess->active = false;
        return false;
    }
    return true;
}

bool lumo_pair_session_evaluate_adv(lumo_pair_session_t *sess,
                                    const lumo_ble_adv_info_t *adv,
                                    bool already_whitelisted,
                                    uint64_t now_ms,
                                    lumo_band_discovered_t *out)
{
    if (!lumo_pair_session_is_active(sess, now_ms) || adv == NULL || out == NULL) {
        return false;
    }
    if (already_whitelisted || adv->rssi_dbm <= LUMO_PAIR_MIN_RSSI_DBM) {
        return false;
    }

    bool name_ok = lumo_band_name_matches(adv->name, adv->name_len);
    if (!name_ok && !(adv->name_len == 0U && adv->has_lumo_svc_uuid)) {
        return false;
    }

    if (sess->has_last_mac && memcmp(sess->last_mac, adv->mac, 6) == 0 &&
        now_ms >= sess->last_emit_ms && (now_ms - sess->last_emit_ms) < LUMO_PAIR_DEDUP_MS) {
        return false;
    }

    memset(out, 0, sizeof(*out));
    memcpy(out->mac, adv->mac, 6);
    lumo_ble_mac_format(adv->mac, out->mac_str);
    if (name_ok && adv->name_len > 0U) {
        size_t copy_len = (adv->name_len < sizeof(out->device_name) - 1U)
                              ? adv->name_len
                              : sizeof(out->device_name) - 1U;
        memcpy(out->device_name, adv->name, copy_len);
        out->device_name[copy_len] = '\0';
    } else {
        snprintf(out->device_name, sizeof(out->device_name), "LUMO Band v2");
    }
    out->rssi_dbm = adv->rssi_dbm;
    out->suggested_slot = (sess->suggested_slot == 1U || sess->suggested_slot == 2U)
                              ? sess->suggested_slot : 1U;
    out->discovered_ms = now_ms;

    sess->has_last_mac = true;
    memcpy(sess->last_mac, adv->mac, 6);
    sess->last_emit_ms = now_ms;
    sess->active = false;
    return true;
}

void lumo_ble_sec_reset(lumo_ble_slot_sec_t *sec)
{
    if (sec == NULL) return;
    memset(sec, 0, sizeof(*sec));
    sec->state = LUMO_BLE_SEC_DISCONNECTED;
}

lumo_ble_sec_action_t lumo_ble_sec_on_connect(lumo_ble_slot_sec_t *sec,
                                              const uint8_t peer_mac[6],
                                              const uint8_t whitelist_mac[6],
                                              bool slot_whitelisted,
                                              bool require_bonding)
{
    if (sec == NULL || peer_mac == NULL || whitelist_mac == NULL ||
        !slot_whitelisted || memcmp(peer_mac, whitelist_mac, 6) != 0) {
        if (sec != NULL) {
            sec->state = LUMO_BLE_SEC_FAILED;
            sec->gatt_ready = false;
        }
        return LUMO_BLE_SEC_ACT_DISCONNECT;
    }

    memcpy(sec->peer_mac, peer_mac, 6);
    sec->has_peer_mac = true;
    sec->gatt_ready = false;
    sec->enc_fail_count = 0;

    if (require_bonding) {
        sec->state = LUMO_BLE_SEC_PAIRING;
        return LUMO_BLE_SEC_ACT_INITIATE_SECURITY;
    }
    sec->state = LUMO_BLE_SEC_CONNECTED_UNSECURED;
    return LUMO_BLE_SEC_ACT_START_GATT;
}

lumo_ble_sec_action_t lumo_ble_sec_on_enc_change(lumo_ble_slot_sec_t *sec,
                                                 int status,
                                                 bool encrypted,
                                                 bool bonded,
                                                 bool require_bonding)
{
    if (sec == NULL) return LUMO_BLE_SEC_ACT_DISCONNECT;
    if (status == 0 && encrypted) {
        if (require_bonding && !bonded) {
            sec->state = LUMO_BLE_SEC_FAILED;
            if (sec->enc_fail_count < UINT8_MAX) sec->enc_fail_count++;
            return LUMO_BLE_SEC_ACT_DISCONNECT;
        }
        sec->state = bonded ? LUMO_BLE_SEC_BONDED : LUMO_BLE_SEC_ENCRYPTED;
        sec->enc_fail_count = 0;
        return LUMO_BLE_SEC_ACT_START_GATT;
    }
    sec->state = LUMO_BLE_SEC_FAILED;
    if (sec->enc_fail_count < UINT8_MAX) sec->enc_fail_count++;
    return LUMO_BLE_SEC_ACT_DISCONNECT;
}

void lumo_ble_sec_on_gatt_ready(lumo_ble_slot_sec_t *sec)
{
    if (sec == NULL) return;
    if (sec->state != LUMO_BLE_SEC_DISCONNECTED && sec->state != LUMO_BLE_SEC_FAILED) {
        sec->gatt_ready = true;
    }
}

void lumo_ble_sec_on_disconnect(lumo_ble_slot_sec_t *sec)
{
    lumo_ble_sec_reset(sec);
}

bool lumo_ble_sec_can_accept_notify(const lumo_ble_slot_sec_t *sec,
                                    uint8_t slot_idx,
                                    const uint8_t whitelist_mac[6],
                                    bool slot_whitelisted,
                                    bool require_bonding)
{
    if (sec == NULL || slot_idx >= LUMO_BAND_MAX_SLOTS ||
        whitelist_mac == NULL || !slot_whitelisted || !sec->has_peer_mac || !sec->gatt_ready) {
        return false;
    }
    if (memcmp(sec->peer_mac, whitelist_mac, 6) != 0) {
        return false;
    }
    if (require_bonding) {
        return sec->state == LUMO_BLE_SEC_BONDED;
    }
    return sec->state == LUMO_BLE_SEC_CONNECTED_UNSECURED ||
           sec->state == LUMO_BLE_SEC_ENCRYPTED ||
           sec->state == LUMO_BLE_SEC_BONDED;
}

bool lumo_ble_unbonded_connect_allowed(bool has_bond, int8_t rssi_dbm, bool require_bonding)
{
    if (!require_bonding || has_bond) return true;
    return rssi_dbm > LUMO_PAIR_MIN_RSSI_DBM;
}

bool lumo_band_decode_0x02(const uint8_t *buf, size_t len, lumo_band_pkt_0x02_t *out)
{
    if (buf == NULL || out == NULL || len != LUMO_BAND_PKT_SAMPLE_LEN) return false;
    if (buf[0] != LUMO_BAND_PKT_SAMPLE_VER || buf[1] > 4U) return false;

    out->state = buf[1];
    out->mag_x100 = read_u16_le(&buf[2]);
    out->peak_x100 = read_u16_le(&buf[4]);
    out->heart_rate = buf[6];
    out->steps = read_u16_le(&buf[7]);
    out->battery = buf[9];
    return true;
}

bool lumo_band_decode_0x03(const uint8_t *buf, size_t len, lumo_band_pkt_0x03_t *out)
{
    if (buf == NULL || out == NULL || len != LUMO_BAND_PKT_DIAG_LEN) return false;
    if (buf[0] != LUMO_BAND_PKT_DIAG_VER || buf[1] > 4U) return false;

    out->state = buf[1];
    out->sequence = read_u16_le(&buf[2]);
    out->age_ms = read_u16_le(&buf[4]);
    for (int i = 0; i < 3; i++) {
        out->accel_raw[i] = (int16_t)read_u16_le(&buf[6 + 2 * i]);
        out->gyro_raw[i] = (int16_t)read_u16_le(&buf[12 + 2 * i]);
    }
    out->mag_x100 = read_u16_le(&buf[18]);
    return true;
}
