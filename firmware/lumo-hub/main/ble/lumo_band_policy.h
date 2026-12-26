/**
 * @file lumo_band_policy.h
 * @brief Host-testable BLE Whitelist, Bonding SM, Near-field Pair Mode & 0x02/0x03 codec.
 */
#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_PAIR_MIN_RSSI_DBM        (-55)
#define LUMO_PAIR_DEFAULT_DURATION_MS 60000U
#define LUMO_PAIR_DEDUP_MS            5000U

#define LUMO_BAND_PKT_SAMPLE_VER 0x02U
#define LUMO_BAND_PKT_SAMPLE_LEN 12U
#define LUMO_BAND_PKT_DIAG_VER   0x03U
#define LUMO_BAND_PKT_DIAG_LEN   20U

extern const uint8_t LUMO_BAND_SVC_UUID128_LE[16];

typedef enum {
    LUMO_BLE_SEC_DISCONNECTED = 0,
    LUMO_BLE_SEC_CONNECTED_UNSECURED,
    LUMO_BLE_SEC_PAIRING,
    LUMO_BLE_SEC_ENCRYPTED,
    LUMO_BLE_SEC_BONDED,
    LUMO_BLE_SEC_FAILED,
} lumo_ble_sec_state_t;

typedef enum {
    LUMO_BLE_SEC_ACT_NONE = 0,
    LUMO_BLE_SEC_ACT_INITIATE_SECURITY,
    LUMO_BLE_SEC_ACT_START_GATT,
    LUMO_BLE_SEC_ACT_DISCONNECT,
} lumo_ble_sec_action_t;

typedef struct {
    lumo_ble_sec_state_t state;
    uint8_t peer_mac[6];
    bool has_peer_mac;
    bool gatt_ready;
    uint8_t enc_fail_count;
} lumo_ble_slot_sec_t;

typedef struct {
    uint8_t mac[6];
    int8_t rssi_dbm;
    char name[24];
    size_t name_len;
    bool has_lumo_svc_uuid;
} lumo_ble_adv_info_t;

typedef struct {
    uint8_t mac[6];
    char mac_str[18];
    char device_name[24];
    int8_t rssi_dbm;
    uint8_t suggested_slot;
    uint64_t discovered_ms;
} lumo_band_discovered_t;

typedef struct {
    bool active;
    uint64_t started_ms;
    uint64_t deadline_ms;
    uint8_t suggested_slot;
    bool has_last_mac;
    uint8_t last_mac[6];
    uint64_t last_emit_ms;
} lumo_pair_session_t;

typedef struct {
    uint8_t state;
    uint16_t mag_x100;
    uint16_t peak_x100;
    uint8_t heart_rate;
    uint16_t steps;
    uint8_t battery;
} lumo_band_pkt_0x02_t;

typedef struct {
    uint8_t state;
    uint16_t sequence;
    uint16_t age_ms;
    int16_t accel_raw[3];
    int16_t gyro_raw[3];
    uint16_t mag_x100;
} lumo_band_pkt_0x03_t;

bool lumo_band_name_matches(const char *name, size_t len);
bool lumo_band_uuid128_matches(const uint8_t uuid_le[16]);

void lumo_pair_session_init(lumo_pair_session_t *sess);
bool lumo_pair_session_start(lumo_pair_session_t *sess,
                             uint64_t now_ms,
                             uint32_t duration_ms,
                             int free_slot_idx);
void lumo_pair_session_stop(lumo_pair_session_t *sess);
bool lumo_pair_session_is_active(lumo_pair_session_t *sess, uint64_t now_ms);
bool lumo_pair_session_evaluate_adv(lumo_pair_session_t *sess,
                                    const lumo_ble_adv_info_t *adv,
                                    bool already_whitelisted,
                                    uint64_t now_ms,
                                    lumo_band_discovered_t *out);

void lumo_ble_sec_reset(lumo_ble_slot_sec_t *sec);
lumo_ble_sec_action_t lumo_ble_sec_on_connect(lumo_ble_slot_sec_t *sec,
                                              const uint8_t peer_mac[6],
                                              const uint8_t whitelist_mac[6],
                                              bool slot_whitelisted,
                                              bool require_bonding);
lumo_ble_sec_action_t lumo_ble_sec_on_enc_change(lumo_ble_slot_sec_t *sec,
                                                 int status,
                                                 bool encrypted,
                                                 bool bonded,
                                                 bool require_bonding);
void lumo_ble_sec_on_gatt_ready(lumo_ble_slot_sec_t *sec);
void lumo_ble_sec_on_disconnect(lumo_ble_slot_sec_t *sec);
bool lumo_ble_sec_can_accept_notify(const lumo_ble_slot_sec_t *sec,
                                    uint8_t slot_idx,
                                    const uint8_t whitelist_mac[6],
                                    bool slot_whitelisted,
                                    bool require_bonding);
bool lumo_ble_unbonded_connect_allowed(bool has_bond, int8_t rssi_dbm, bool require_bonding);

bool lumo_band_decode_0x02(const uint8_t *buf, size_t len, lumo_band_pkt_0x02_t *out);
bool lumo_band_decode_0x03(const uint8_t *buf, size_t len, lumo_band_pkt_0x03_t *out);

#ifdef __cplusplus
}
#endif
