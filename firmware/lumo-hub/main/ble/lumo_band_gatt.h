#pragma once

#include <stdbool.h>
#include <stdint.h>
#include "host/ble_hs.h"
#include "freertos/FreeRTOS.h"
#include "lumo_band_policy.h"

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    bool connecting;
    bool svc_found;
    bool chr_found;
    bool cccd_found;
    uint16_t conn_handle;
    uint16_t svc_start;
    uint16_t svc_end;
    uint16_t sample_handle;
    uint16_t cccd_handle;
    ble_addr_t peer_addr;
} lumo_ble_slot_conn_t;

extern const ble_uuid128_t g_lumo_ble_svc_uuid;
extern const ble_uuid128_t g_lumo_ble_chr_uuid;

void lumo_band_gatt_init_conns(lumo_ble_slot_conn_t *conns,
                                 void (*on_done)(void),
                                 void (*on_subscribed)(uint8_t slot));
void lumo_band_gatt_fail(uint8_t slot, const char *stage);
int lumo_band_gatt_start_discovery(uint8_t slot);
void lumo_band_gatt_handle_notify(uint8_t slot, const uint8_t *payload, uint16_t length, portMUX_TYPE *lock);
void lumo_band_gatt_parse_adv(const uint8_t *data,
                              uint8_t length_data,
                              const uint8_t mac[6],
                              int8_t rssi,
                              lumo_ble_adv_info_t *out);
bool lumo_band_gatt_peer_is_bonded(const ble_addr_t *addr);
void lumo_band_gatt_delete_peer_bonds(const uint8_t mac[6]);

#ifdef __cplusplus
}
#endif
