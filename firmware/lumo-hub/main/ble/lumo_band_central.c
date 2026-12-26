/**
 * @file lumo_band_central.c
 * @brief 2-Slot NimBLE Central GAP + Bonding + Near-field Pair (MAX_CONN=3).
 */
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#include "sdkconfig.h"
#include "esp_err.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "host/ble_gap.h"
#include "host/ble_hs.h"
#include "host/ble_store.h"
#include "host/util/util.h"
#include "nimble/nimble_port.h"
#include "nimble/nimble_port_freertos.h"
#include "os/os_mbuf.h"
#include "lumo_band_central.h"
#include "lumo_band_gatt.h"
#include "lumo_band_policy.h"
#include "lumo_band_state.h"
#include "lumo_imu_ai.h"
#ifdef CONFIG_LUMO_BLE_REQUIRE_BONDING
#define LUMO_REQUIRE_BONDING true
#else
#define LUMO_REQUIRE_BONDING false
#endif
void ble_store_config_init(void);
static const char *TAG = "BAND_BLE";
#define s_lock g_lumo_band_lock
static lumo_ble_slot_conn_t s_conns[LUMO_BAND_MAX_SLOTS];
static lumo_ble_slot_sec_t s_slot_sec[LUMO_BAND_MAX_SLOTS];
static lumo_pair_session_t s_pair_sess;
static lumo_band_discovered_t s_last_discovered;
static bool s_has_discovered = false;
static uint8_t s_own_addr_type;
static bool s_ble_ready = false;
static bool s_scanning = false;
static bool s_connect_pending = false;
static uint8_t s_pending_slot = 0;
static ble_addr_t s_pending_addr;
static int gap_event(struct ble_gap_event *event, void *arg);
static void ensure_scanning(void);
static uint64_t now_ms(void) { return (uint64_t)(esp_timer_get_time() / 1000ULL); }

static int find_slot_by_conn_handle(uint16_t conn_handle)
{
    if (conn_handle == BLE_HS_CONN_HANDLE_NONE) return -1;
    for (int i = 0; i < (int)LUMO_BAND_MAX_SLOTS; i++) {
        if (s_conns[i].conn_handle == conn_handle) return i;
    }
    return -1;
}

static bool any_slot_connecting(void)
{
    for (int i = 0; i < (int)LUMO_BAND_MAX_SLOTS; i++) {
        if (s_conns[i].connecting) return true;
    }
    return false;
}

static void reset_slot_conn(uint8_t slot)
{
    if (slot >= LUMO_BAND_MAX_SLOTS) return;
    memset(&s_conns[slot], 0, sizeof(s_conns[slot]));
    s_conns[slot].conn_handle = BLE_HS_CONN_HANDLE_NONE;
    lumo_ble_sec_reset(&s_slot_sec[slot]);
}

static void on_gatt_subscribed(uint8_t slot)
{
    if (slot >= LUMO_BAND_MAX_SLOTS) return;
    portENTER_CRITICAL(&s_lock); lumo_ble_sec_on_gatt_ready(&s_slot_sec[slot]); portEXIT_CRITICAL(&s_lock);
}

static bool needs_scan_locked(void)
{
    if (lumo_pair_session_is_active(&s_pair_sess, now_ms()) && band_slots_find_free_slot() >= 0) return true;
    for (int i = 0; i < (int)LUMO_BAND_MAX_SLOTS; i++) {
        if (g_band_slots[i].configured && g_band_slots[i].whitelisted &&
            s_conns[i].conn_handle == BLE_HS_CONN_HANDLE_NONE && !s_conns[i].connecting) return true;
    }
#if CONFIG_LUMO_BLE_DEV_AUTO_CONNECT
    if (band_slots_configured_count() == 0 && s_conns[0].conn_handle == BLE_HS_CONN_HANDLE_NONE) return true;
#endif
    return false;
}

static void connect_pending_target(void)
{
    portENTER_CRITICAL(&s_lock);
    if (!s_connect_pending || any_slot_connecting()) { portEXIT_CRITICAL(&s_lock); return; }
    uint8_t slot = s_pending_slot;
    ble_addr_t addr = s_pending_addr;
    s_connect_pending = false;
    if (slot >= LUMO_BAND_MAX_SLOTS || s_conns[slot].conn_handle != BLE_HS_CONN_HANDLE_NONE) { portEXIT_CRITICAL(&s_lock); return; }
    s_conns[slot].connecting = true;
    s_conns[slot].peer_addr = addr;
    portEXIT_CRITICAL(&s_lock);

    if (ble_gap_connect(s_own_addr_type, &addr, 15000, NULL, gap_event, (void *)(uintptr_t)slot) != 0) {
        portENTER_CRITICAL(&s_lock); s_conns[slot].connecting = false; portEXIT_CRITICAL(&s_lock);
        ensure_scanning();
    }
}

static void ensure_scanning(void)
{
    portENTER_CRITICAL(&s_lock);
    const bool start = s_ble_ready && !s_scanning && !s_connect_pending && !any_slot_connecting() && needs_scan_locked();
    if (start) s_scanning = true;
    const bool pairing = lumo_pair_session_is_active(&s_pair_sess, now_ms());
    portEXIT_CRITICAL(&s_lock);
    if (!start) return;
    struct ble_gap_disc_params params = {.itvl = 0x0020, .window = 0x0010, .passive = 0};
    if (ble_gap_disc(s_own_addr_type, BLE_HS_FOREVER, &params, gap_event, NULL) == 0) {
        ESP_LOGI(TAG, "BLE scan active (pairing=%d)", (int)pairing);
    } else { portENTER_CRITICAL(&s_lock); s_scanning = false; portEXIT_CRITICAL(&s_lock); }
}

static void handle_disc_event(const struct ble_gap_disc_desc *disc)
{
    portENTER_CRITICAL(&s_lock);
    const bool busy = !s_scanning || s_connect_pending || any_slot_connecting();
    portEXIT_CRITICAL(&s_lock);
    if (busy) return;
    uint8_t mac[6];
    lumo_ble_mac_from_nimble(disc->addr.val, mac);
    portENTER_CRITICAL(&s_lock);
    int target_slot = band_slots_find_by_mac(mac);
    const bool skip = target_slot >= 0 && (!g_band_slots[target_slot].whitelisted || s_conns[target_slot].conn_handle != BLE_HS_CONN_HANDLE_NONE);
    portEXIT_CRITICAL(&s_lock);
    if (skip) return;
    if (target_slot >= 0 && !lumo_ble_unbonded_connect_allowed(lumo_band_gatt_peer_is_bonded(&disc->addr), disc->rssi, LUMO_REQUIRE_BONDING)) return;
    if (target_slot < 0) {
        lumo_ble_adv_info_t adv;
        lumo_band_gatt_parse_adv(disc->data, disc->length_data, mac, disc->rssi, &adv);
        lumo_band_discovered_t found;
        portENTER_CRITICAL(&s_lock);
        bool hit = lumo_pair_session_evaluate_adv(&s_pair_sess, &adv, false, now_ms(), &found);
        if (hit) { s_last_discovered = found; s_has_discovered = true; s_scanning = false; }
        portEXIT_CRITICAL(&s_lock);
        if (hit) {
            ESP_LOGI(TAG, "Near-field Band found: %s (%s rssi=%d)", found.mac_str, found.device_name, found.rssi_dbm);
            (void)ble_gap_disc_cancel();
            return;
        }
#if CONFIG_LUMO_BLE_DEV_AUTO_CONNECT
        portENTER_CRITICAL(&s_lock);
        if (band_slots_configured_count() == 0 && s_conns[0].conn_handle == BLE_HS_CONN_HANDLE_NONE &&
            (lumo_band_name_matches(adv.name, adv.name_len) || adv.has_lumo_svc_uuid)) {
            target_slot = 0; g_band_slots[0].configured = true; g_band_slots[0].whitelisted = true;
            memcpy(g_band_slots[0].mac, mac, 6); lumo_ai_slot_assign(0, mac, LUMO_WEAR_WRIST_BAND);
        }
        portEXIT_CRITICAL(&s_lock);
#endif
    }
    if (target_slot < 0) return;
    portENTER_CRITICAL(&s_lock);
    s_pending_slot = (uint8_t)target_slot; s_pending_addr = disc->addr; s_connect_pending = true; s_scanning = false;
    portEXIT_CRITICAL(&s_lock);
    if (ble_gap_disc_cancel() == 0) connect_pending_target();
    else { portENTER_CRITICAL(&s_lock); s_connect_pending = false; portEXIT_CRITICAL(&s_lock); }
}

static void handle_sec_action(uint8_t slot, lumo_ble_sec_action_t act, uint16_t conn_handle)
{
    if (act == LUMO_BLE_SEC_ACT_DISCONNECT) lumo_band_gatt_fail(slot, "whitelist/bonding rejected");
    else if (act == LUMO_BLE_SEC_ACT_INITIATE_SECURITY) {
        if (ble_gap_security_initiate(conn_handle) != 0) lumo_band_gatt_fail(slot, "sec init");
    } else if (act == LUMO_BLE_SEC_ACT_START_GATT && !s_conns[slot].svc_found) {
        if (lumo_band_gatt_start_discovery(slot) != 0) lumo_band_gatt_fail(slot, "svc disc start");
    }
}

static int gap_event(struct ble_gap_event *event, void *arg)
{
    uint8_t slot_arg = (uint8_t)(uintptr_t)arg;
    switch (event->type) {
    case BLE_GAP_EVENT_DISC:
        handle_disc_event(&event->disc);
        return 0;
    case BLE_GAP_EVENT_DISC_COMPLETE:
        portENTER_CRITICAL(&s_lock); s_scanning = false; portEXIT_CRITICAL(&s_lock);
        if (s_connect_pending) connect_pending_target(); else ensure_scanning();
        return 0;
    case BLE_GAP_EVENT_CONNECT: {
        if (slot_arg >= LUMO_BAND_MAX_SLOTS) return 0;
        if (event->connect.status != 0) {
            portENTER_CRITICAL(&s_lock); s_conns[slot_arg].connecting = false; portEXIT_CRITICAL(&s_lock);
            ensure_scanning();
            return 0;
        }
        uint16_t ch = event->connect.conn_handle;
        struct ble_gap_conn_desc desc = {0};
        uint8_t peer_mac[6];
        portENTER_CRITICAL(&s_lock);
        s_conns[slot_arg].connecting = false; s_conns[slot_arg].conn_handle = ch;
        s_conns[slot_arg].svc_found = s_conns[slot_arg].chr_found = s_conns[slot_arg].cccd_found = false;
        const uint8_t *fallback_raw = s_conns[slot_arg].peer_addr.val;
        portEXIT_CRITICAL(&s_lock);
        const uint8_t *raw = (ble_gap_conn_find(ch, &desc) == 0) ? desc.peer_id_addr.val : fallback_raw;
        lumo_ble_mac_from_nimble(raw, peer_mac);
        portENTER_CRITICAL(&s_lock);
        band_slot_set_connected(slot_arg, true);
        lumo_ble_sec_action_t act = lumo_ble_sec_on_connect(&s_slot_sec[slot_arg], peer_mac, g_band_slots[slot_arg].mac, g_band_slots[slot_arg].whitelisted, LUMO_REQUIRE_BONDING);
        portEXIT_CRITICAL(&s_lock);
        handle_sec_action(slot_arg, act, ch);
        return 0;
    }
    case BLE_GAP_EVENT_ENC_CHANGE: {
        int slot = find_slot_by_conn_handle(event->enc_change.conn_handle);
        if (slot < 0) return 0;
        struct ble_gap_conn_desc desc = {0};
        bool enc = false, bonded = false;
        if (ble_gap_conn_find(event->enc_change.conn_handle, &desc) == 0) {
            enc = desc.sec_state.encrypted != 0; bonded = desc.sec_state.bonded != 0;
        }
        portENTER_CRITICAL(&s_lock);
        lumo_ble_sec_action_t act = lumo_ble_sec_on_enc_change(
            &s_slot_sec[slot], event->enc_change.status, enc, bonded, LUMO_REQUIRE_BONDING);
        band_slot_set_bonded((uint8_t)slot, event->enc_change.status == 0 && enc && bonded);
        portEXIT_CRITICAL(&s_lock);
        handle_sec_action((uint8_t)slot, act, event->enc_change.conn_handle);
        return 0;
    }
    case BLE_GAP_EVENT_REPEAT_PAIRING: {
        if (!lumo_band_central_is_pairing()) return BLE_GAP_REPEAT_PAIRING_IGNORE;
        struct ble_gap_conn_desc desc;
        if (ble_gap_conn_find(event->repeat_pairing.conn_handle, &desc) == 0) (void)ble_store_util_delete_peer(&desc.peer_id_addr);
        return BLE_GAP_REPEAT_PAIRING_RETRY;
    }
    case BLE_GAP_EVENT_DISCONNECT: {
        portENTER_CRITICAL(&s_lock);
        int slot = find_slot_by_conn_handle(event->disconnect.conn.conn_handle);
        if (slot >= 0) { reset_slot_conn((uint8_t)slot); band_slot_set_connected((uint8_t)slot, false); }
        portEXIT_CRITICAL(&s_lock);
        if (slot >= 0) ESP_LOGW(TAG, "Slot %d disconnected (reason=%d)", slot + 1, event->disconnect.reason);
        ensure_scanning();
        return 0;
    }
    case BLE_GAP_EVENT_NOTIFY_RX: {
        int slot = find_slot_by_conn_handle(event->notify_rx.conn_handle);
        if (slot < 0 || event->notify_rx.attr_handle != s_conns[slot].sample_handle) return 0;
        portENTER_CRITICAL(&s_lock);
        bool ok = lumo_ble_sec_can_accept_notify(
            &s_slot_sec[slot], (uint8_t)slot, g_band_slots[slot].mac, g_band_slots[slot].whitelisted, LUMO_REQUIRE_BONDING);
        portEXIT_CRITICAL(&s_lock);
        if (!ok) return 0;
        uint16_t length = (uint16_t)OS_MBUF_PKTLEN(event->notify_rx.om);
        if (length != LUMO_BAND_PKT_SAMPLE_LEN && length != LUMO_BAND_PKT_DIAG_LEN) return 0;
        uint8_t payload[LUMO_BAND_PKT_DIAG_LEN];
        if (os_mbuf_copydata(event->notify_rx.om, 0, length, payload) == 0) lumo_band_gatt_handle_notify((uint8_t)slot, payload, length, &s_lock);
        return 0;
    }
    default: return 0;
    }
}

static void on_reset(int reason) { ESP_LOGE(TAG, "NimBLE reset; reason=%d", reason); }
static void on_sync(void)
{
    if (ble_hs_util_ensure_addr(0) == 0 && ble_hs_id_infer_auto(0, &s_own_addr_type) == 0) {
        portENTER_CRITICAL(&s_lock); s_ble_ready = true; portEXIT_CRITICAL(&s_lock);
        ensure_scanning();
    }
}
static void host_task(void *param) { (void)param; nimble_port_run(); nimble_port_freertos_deinit(); }

esp_err_t lumo_band_central_start(void)
{
    lumo_ai_run_self_test();
    lumo_pair_session_init(&s_pair_sess);
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) reset_slot_conn(i);
    lumo_band_gatt_init_conns(s_conns, ensure_scanning, on_gatt_subscribed);
    esp_err_t err = nimble_port_init();
    if (err != ESP_OK) return err;
    ble_hs_cfg.reset_cb = on_reset; ble_hs_cfg.sync_cb = on_sync;
    ble_hs_cfg.sm_io_cap = BLE_SM_IO_CAP_NO_IO; ble_hs_cfg.sm_bonding = 1; ble_hs_cfg.sm_mitm = 0; ble_hs_cfg.sm_sc = 1;
    ble_hs_cfg.sm_our_key_dist = BLE_SM_PAIR_KEY_DIST_ENC | BLE_SM_PAIR_KEY_DIST_ID;
    ble_hs_cfg.sm_their_key_dist = BLE_SM_PAIR_KEY_DIST_ENC | BLE_SM_PAIR_KEY_DIST_ID;
    ble_hs_cfg.store_status_cb = ble_store_util_status_rr;
    ble_store_config_init();
    nimble_port_freertos_init(host_task);
    ESP_LOGI(TAG, "NimBLE 2-slot central started (MAX_CONN=%d bonding=%d)", CONFIG_BT_NIMBLE_MAX_CONNECTIONS, (int)LUMO_REQUIRE_BONDING);
    return ESP_OK;
}

void lumo_band_central_apply_whitelist(const lumo_band_whitelist_entry_t *entries, size_t count)
{
    uint8_t old_mac[LUMO_BAND_MAX_SLOTS][6];
    bool old_cfg[LUMO_BAND_MAX_SLOTS], ready;
    uint16_t term_handles[LUMO_BAND_MAX_SLOTS];
    portENTER_CRITICAL(&s_lock);
    ready = s_ble_ready;
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        old_cfg[i] = g_band_slots[i].configured;
        memcpy(old_mac[i], g_band_slots[i].mac, 6);
        term_handles[i] = s_conns[i].conn_handle;
    }
    uint8_t changed = band_slots_apply_whitelist(entries, count);
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) if ((changed & (1U << i)) != 0) lumo_ble_sec_reset(&s_slot_sec[i]);
    portEXIT_CRITICAL(&s_lock);
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        if ((changed & (1U << i)) == 0) continue;
        if (term_handles[i] != BLE_HS_CONN_HANDLE_NONE) (void)ble_gap_terminate(term_handles[i], BLE_ERR_REM_USER_CONN_TERM);
        if (ready && old_cfg[i]) lumo_band_gatt_delete_peer_bonds(old_mac[i]);
    }
    ensure_scanning();
}

bool lumo_band_central_start_pair_mode(uint32_t duration_ms)
{
    portENTER_CRITICAL(&s_lock);
    const int free_slot = band_slots_find_free_slot();
    const bool ok = free_slot >= 0 && lumo_pair_session_start(&s_pair_sess, now_ms(), duration_ms, free_slot);
    if (free_slot >= 0) s_has_discovered = false;
    portEXIT_CRITICAL(&s_lock);
    if (ok) ensure_scanning();
    return ok;
}

void lumo_band_central_stop_pair_mode(void) { portENTER_CRITICAL(&s_lock); lumo_pair_session_stop(&s_pair_sess); portEXIT_CRITICAL(&s_lock); }

bool lumo_band_central_is_pairing(void)
{
    portENTER_CRITICAL(&s_lock); const bool pairing = lumo_pair_session_is_active(&s_pair_sess, now_ms()); portEXIT_CRITICAL(&s_lock);
    return pairing;
}

bool lumo_band_central_consume_discovered(lumo_band_discovered_t *out)
{
    if (out == NULL) return false;
    portENTER_CRITICAL(&s_lock); bool hit = s_has_discovered; if (hit) { *out = s_last_discovered; s_has_discovered = false; } portEXIT_CRITICAL(&s_lock);
    return hit;
}

uint8_t lumo_band_central_paired_count(void)
{
    portENTER_CRITICAL(&s_lock); const uint8_t count = band_slots_configured_count(); portEXIT_CRITICAL(&s_lock);
    return count;
}
