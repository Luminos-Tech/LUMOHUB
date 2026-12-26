/**
 * @file lumo_band_gatt.c
 * @brief NimBLE GATT discovery & 0x02/0x03 notify packet handler for 2 Band slots.
 */
#include "lumo_band_gatt.h"

#include <string.h>
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "host/ble_gap.h"
#include "host/ble_gatt.h"
#include "host/ble_hs_adv.h"
#include "host/ble_store.h"

#include "lumo_band_policy.h"
#include "lumo_band_state.h"
#include "lumo_imu_ai.h"
#include "net/lumo_time.h"

static const char *TAG = "BAND_GATT";
static lumo_ble_slot_conn_t *s_conns = NULL;
static void (*s_on_done_cb)(void) = NULL;
static void (*s_on_subscribed_cb)(uint8_t slot) = NULL;

const ble_uuid128_t g_lumo_ble_svc_uuid = BLE_UUID128_INIT(
    0xf0, 0xde, 0xbc, 0x9a, 0x78, 0x56, 0x34, 0x12,
    0x78, 0x56, 0x34, 0x12, 0x78, 0x56, 0x34, 0x12);
const ble_uuid128_t g_lumo_ble_chr_uuid = BLE_UUID128_INIT(
    0xf1, 0xde, 0xbc, 0x9a, 0x78, 0x56, 0x34, 0x12,
    0x78, 0x56, 0x34, 0x12, 0x78, 0x56, 0x34, 0x12);

void lumo_band_gatt_init_conns(lumo_ble_slot_conn_t *conns,
                                 void (*on_done)(void),
                                 void (*on_subscribed)(uint8_t slot))
{
    s_conns = conns;
    s_on_done_cb = on_done;
    s_on_subscribed_cb = on_subscribed;
}

void lumo_band_gatt_fail(uint8_t slot, const char *stage)
{
    if (!s_conns || slot >= LUMO_BAND_MAX_SLOTS) return;
    ESP_LOGE(TAG, "Slot %u %s failed", (unsigned)(slot + 1U), stage);
    if (s_conns[slot].conn_handle != BLE_HS_CONN_HANDLE_NONE) {
        (void)ble_gap_terminate(s_conns[slot].conn_handle, BLE_ERR_REM_USER_CONN_TERM);
    } else {
        s_conns[slot].connecting = false;
        if (s_on_done_cb) s_on_done_cb();
    }
}

static int subscription_written(uint16_t conn_handle,
                                const struct ble_gatt_error *error,
                                struct ble_gatt_attr *attr,
                                void *arg)
{
    (void)conn_handle; (void)attr;
    uint8_t slot = (uint8_t)(uintptr_t)arg;
    if (error->status == 0) {
        ESP_LOGI(TAG, "Slot %u subscribed to Band notifications", (unsigned)(slot + 1U));
        if (s_on_subscribed_cb) s_on_subscribed_cb(slot);
        if (s_on_done_cb) s_on_done_cb();
        return 0;
    }
    lumo_band_gatt_fail(slot, "CCCD write");
    return error->status;
}

static int descriptor_discovered(uint16_t conn_handle,
                                 const struct ble_gatt_error *error,
                                 uint16_t chr_val_handle,
                                 const struct ble_gatt_dsc *descriptor,
                                 void *arg)
{
    (void)chr_val_handle;
    uint8_t slot = (uint8_t)(uintptr_t)arg;
    if (!s_conns || slot >= LUMO_BAND_MAX_SLOTS) return BLE_HS_EINVAL;

    if (error->status == 0 && descriptor != NULL) {
        if (!s_conns[slot].cccd_found &&
            ble_uuid_cmp(&descriptor->uuid.u, BLE_UUID16_DECLARE(BLE_GATT_DSC_CLT_CFG_UUID16)) == 0) {
            s_conns[slot].cccd_found = true;
            s_conns[slot].cccd_handle = descriptor->handle;
        }
        return 0;
    }
    if (error->status == BLE_HS_EDONE) {
        if (!s_conns[slot].cccd_found) {
            lumo_band_gatt_fail(slot, "CCCD missing");
            return BLE_HS_ENOENT;
        }
        uint8_t en[2] = {1, 0};
        int rc = ble_gattc_write_flat(conn_handle, s_conns[slot].cccd_handle, en, sizeof(en),
                                      subscription_written, (void *)(uintptr_t)slot);
        if (rc != 0) lumo_band_gatt_fail(slot, "CCCD write");
        return rc;
    }
    lumo_band_gatt_fail(slot, "CCCD discovery");
    return error->status;
}

static int characteristic_discovered(uint16_t conn_handle,
                                     const struct ble_gatt_error *error,
                                     const struct ble_gatt_chr *chr,
                                     void *arg)
{
    uint8_t slot = (uint8_t)(uintptr_t)arg;
    if (!s_conns || slot >= LUMO_BAND_MAX_SLOTS) return BLE_HS_EINVAL;

    if (error->status == 0 && chr != NULL) {
        if (!s_conns[slot].chr_found) {
            if ((chr->properties & BLE_GATT_CHR_PROP_NOTIFY) == 0) {
                lumo_band_gatt_fail(slot, "characteristic missing NOTIFY");
                return BLE_HS_ENOTSUP;
            }
            s_conns[slot].chr_found = true;
            s_conns[slot].sample_handle = chr->val_handle;
        }
        return 0;
    }
    if (error->status == BLE_HS_EDONE) {
        if (!s_conns[slot].chr_found) {
            lumo_band_gatt_fail(slot, "characteristic missing");
            return BLE_HS_ENOENT;
        }
        int rc = ble_gattc_disc_all_dscs(conn_handle, s_conns[slot].sample_handle,
                                         s_conns[slot].svc_end, descriptor_discovered,
                                         (void *)(uintptr_t)slot);
        if (rc != 0) lumo_band_gatt_fail(slot, "CCCD disc start");
        return rc;
    }
    lumo_band_gatt_fail(slot, "characteristic discovery");
    return error->status;
}

static int service_discovered(uint16_t conn_handle,
                              const struct ble_gatt_error *error,
                              const struct ble_gatt_svc *svc,
                              void *arg)
{
    uint8_t slot = (uint8_t)(uintptr_t)arg;
    if (!s_conns || slot >= LUMO_BAND_MAX_SLOTS) return BLE_HS_EINVAL;

    if (error->status == 0 && svc != NULL) {
        if (!s_conns[slot].svc_found) {
            s_conns[slot].svc_found = true;
            s_conns[slot].svc_start = svc->start_handle;
            s_conns[slot].svc_end = svc->end_handle;
        }
        return 0;
    }
    if (error->status == BLE_HS_EDONE) {
        if (!s_conns[slot].svc_found) {
            lumo_band_gatt_fail(slot, "service missing");
            return BLE_HS_ENOENT;
        }
        int rc = ble_gattc_disc_chrs_by_uuid(conn_handle, s_conns[slot].svc_start,
                                             s_conns[slot].svc_end, &g_lumo_ble_chr_uuid.u,
                                             characteristic_discovered, (void *)(uintptr_t)slot);
        if (rc != 0) lumo_band_gatt_fail(slot, "chr disc start");
        return rc;
    }
    lumo_band_gatt_fail(slot, "service discovery");
    return error->status;
}

int lumo_band_gatt_start_discovery(uint8_t slot)
{
    if (!s_conns || slot >= LUMO_BAND_MAX_SLOTS) return BLE_HS_EINVAL;
    return ble_gattc_disc_svc_by_uuid(s_conns[slot].conn_handle, &g_lumo_ble_svc_uuid.u,
                                      service_discovered, (void *)(uintptr_t)slot);
}

void lumo_band_gatt_handle_notify(uint8_t slot, const uint8_t *payload, uint16_t length, portMUX_TYPE *lock)
{
    if (slot >= LUMO_BAND_MAX_SLOTS || !payload || !lock) return;
    const uint64_t now_ms = (uint64_t)(esp_timer_get_time() / 1000ULL);
    lumo_band_pkt_0x03_t diag;
    lumo_band_pkt_0x02_t sample;

    if (lumo_band_decode_0x03(payload, length, &diag)) {
        bool run_ai = false;
        static float ai_win[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS];
        lumo_wear_mode_t wear_mode = LUMO_WEAR_WRIST_BAND;
        portENTER_CRITICAL(lock);
        band_slot_update_diagnostic(slot, diag.state, diag.sequence, diag.age_ms,
                                    diag.accel_raw, diag.gyro_raw, diag.mag_x100, now_ms);
        if (diag.state != 4U) {
            lumo_ai_slot_push_raw_mpu6050(slot, diag.accel_raw[0], diag.accel_raw[1], diag.accel_raw[2],
                                          diag.gyro_raw[0], diag.gyro_raw[1], diag.gyro_raw[2], now_ms);
            const float mag_g = (float)diag.mag_x100 / 100.0f;
            if (!g_ai_slots[slot].pending_impact_eval && (diag.state == 2U || mag_g >= 2.5f)) {
                g_ai_slots[slot].pending_impact_eval = true;
                g_ai_slots[slot].pending_impact_ms = now_ms;
                band_slot_mark_impact_pending(slot, now_ms);
            }
            if (g_ai_slots[slot].pending_impact_eval &&
                (now_ms - g_ai_slots[slot].pending_impact_ms) >= 1800ULL &&
                lumo_ai_slot_snapshot_window(slot, ai_win, &wear_mode)) {
                g_ai_slots[slot].pending_impact_eval = false;
                run_ai = true;
            }
        }
        portEXIT_CRITICAL(lock);

        if (run_ai) {
            lumo_ai_dual_result_t ai_res;
            lumo_ai_evaluate_window_for_mode(ai_win, wear_mode, &ai_res);
            portENTER_CRITICAL(lock);
            band_slot_update_ai(slot, &ai_res, now_ms);
            portEXIT_CRITICAL(lock);
            ESP_LOGW(TAG, "[Slot %u AI] %s", (unsigned)(slot + 1U), ai_res.commentary);
        }
    } else if (lumo_band_decode_0x02(payload, length, &sample)) {
        uint32_t day = 0;
        const bool has_day = lumo_time_local_hhmm(NULL, &day);
        portENTER_CRITICAL(lock);
        if (has_day) {
            band_slot_set_activity_day(slot, day);
        }
        band_slot_update_telemetry(slot, sample.state, sample.heart_rate, sample.steps,
                                   sample.battery, sample.mag_x100, sample.peak_x100, now_ms);
        portEXIT_CRITICAL(lock);
    }
}

void lumo_band_gatt_parse_adv(const uint8_t *data,
                              uint8_t length_data,
                              const uint8_t mac[6],
                              int8_t rssi,
                              lumo_ble_adv_info_t *out)
{
    if (!out || !mac) return;
    memset(out, 0, sizeof(*out));
    memcpy(out->mac, mac, 6);
    out->rssi_dbm = rssi;

    struct ble_hs_adv_fields fields = {0};
    if (!data || ble_hs_adv_parse_fields(&fields, data, length_data) != 0) return;
    if (fields.name != NULL && fields.name_len > 0) {
        size_t clen = (fields.name_len < sizeof(out->name) - 1U) ? fields.name_len : (sizeof(out->name) - 1U);
        memcpy(out->name, fields.name, clen);
        out->name_len = clen;
    }
    if (fields.uuids128 != NULL) {
        for (uint8_t i = 0; i < fields.num_uuids128; i++) {
            if (lumo_band_uuid128_matches(fields.uuids128[i].value)) {
                out->has_lumo_svc_uuid = true;
                break;
            }
        }
    }
}

bool lumo_band_gatt_peer_is_bonded(const ble_addr_t *addr)
{
    if (!addr) return false;
    struct ble_store_key_sec key = {.peer_addr = *addr};
    struct ble_store_value_sec val = {0};
    return ble_store_read_peer_sec(&key, &val) == 0;
}

void lumo_band_gatt_delete_peer_bonds(const uint8_t mac[6])
{
    if (!mac) return;
    ble_addr_t p = {.type = BLE_ADDR_PUBLIC};
    for (int k = 0; k < 6; k++) p.val[k] = mac[5 - k];
    (void)ble_store_util_delete_peer(&p);
    p.type = BLE_ADDR_RANDOM;
    (void)ble_store_util_delete_peer(&p);
}
