#include <stdbool.h>
#include <stdint.h>
#include <string.h>

#include "esp_err.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_system.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "host/ble_hs.h"
#include "host/ble_hs_mbuf.h"
#include "host/ble_store.h"
#include "host/util/util.h"
#include "lumo_band_config.h"
#include "lumo_band_proto.h"
#include "mpu6050.h"
#include "nimble/nimble_port.h"
#include "nimble/nimble_port_freertos.h"
#include "nvs_flash.h"
#include "os/os_mbuf.h"
#include "services/gap/ble_svc_gap.h"
#include "services/gatt/ble_svc_gatt.h"

#define DEVICE_NAME                     LUMO_BAND_PROTO_NAME_C3
#define BAND_FW_VERSION                 "v0.6.0-phase3.1-unified"
#define BLE_SAMPLE_PERIOD_MS            1000
#define BLE_FALL_NOTIFY_PERIOD_MS       5000
#define MPU_DIAGNOSTIC_PERIOD_MS        2000
#define MPU_DIAGNOSTIC_BURST_PERIOD_MS  100
#define BAND_PROTO_BATTERY_PCT          100U

void ble_store_config_init(void);

static const char *TAG = "lumo_c3_band";

/* NimBLE stores 128-bit UUID bytes least-significant byte first (12345678-...f0/f1). */
static const ble_uuid128_t service_uuid = BLE_UUID128_INIT(
    0xf0, 0xde, 0xbc, 0x9a, 0x78, 0x56, 0x34, 0x12,
    0x78, 0x56, 0x34, 0x12, 0x78, 0x56, 0x34, 0x12);
static const ble_uuid128_t sample_uuid = BLE_UUID128_INIT(
    0xf1, 0xde, 0xbc, 0x9a, 0x78, 0x56, 0x34, 0x12,
    0x78, 0x56, 0x34, 0x12, 0x78, 0x56, 0x34, 0x12);

static uint8_t own_addr_type;
static uint8_t sample_value[LUMO_BAND_PKT_SAMPLE_SIZE];
static uint16_t sample_handle;
static uint16_t connection_handle = BLE_HS_CONN_HANDLE_NONE;
static bool notify_enabled;
static portMUX_TYPE state_lock = portMUX_INITIALIZER_UNLOCKED;

static int gap_event(struct ble_gap_event *event, void *arg);

static const char *payload_state_name(uint8_t state)
{
    switch (state) {
    case 0: return "IDLE";
    case 1: return "MOVE";
    case 2: return "IMPACT_WAIT";
    case 3: return "FALL_CONFIRMED";
    case 4: return "SENSOR_OFFLINE";
    default: return "UNKNOWN";
    }
}

static uint8_t payload_state(const mpu6050_snapshot_t *snapshot)
{
    if (!snapshot->sensor_online) return 4;
    switch (snapshot->state) {
    case STATE_IMPACT_WAIT:    return 2;
    case STATE_FALL_CONFIRMED: return 3;
    case STATE_RECOVERED:      return 1;
    case STATE_IDLE:           return snapshot->moving ? 1 : 0;
    default:                   return 4;
    }
}

static void log_ble_mac(void)
{
    uint8_t mac[6] = {0};
    esp_err_t err = esp_read_mac(mac, ESP_MAC_BT);
    if (err != ESP_OK) err = esp_efuse_mac_get_default(mac);

    if (err == ESP_OK) {
        ESP_LOGI(TAG, "BLE MAC: %02X:%02X:%02X:%02X:%02X:%02X",
                 mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
        ESP_LOGI(TAG, "QR payload: LUMOBAND:%02X:%02X:%02X:%02X:%02X:%02X",
                 mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    } else {
        ESP_LOGE(TAG, "Cannot read BLE MAC: %s", esp_err_to_name(err));
    }
}

static int sample_access(uint16_t conn_handle, uint16_t attr_handle, struct ble_gatt_access_ctxt *ctxt, void *arg)
{
    uint8_t snapshot[LUMO_BAND_PKT_SAMPLE_SIZE];
    (void)conn_handle; (void)attr_handle; (void)arg;
    if (ctxt->op != BLE_GATT_ACCESS_OP_READ_CHR) return BLE_ATT_ERR_UNLIKELY;

    portENTER_CRITICAL(&state_lock);
    memcpy(snapshot, sample_value, sizeof(snapshot));
    portEXIT_CRITICAL(&state_lock);
    return os_mbuf_append(ctxt->om, snapshot, sizeof(snapshot)) == 0 ? 0 : BLE_ATT_ERR_INSUFFICIENT_RES;
}

static const struct ble_gatt_svc_def gatt_services[] = {
    {
        .type = BLE_GATT_SVC_TYPE_PRIMARY,
        .uuid = &service_uuid.u,
        .characteristics = (struct ble_gatt_chr_def[]) {
            {
                .uuid = &sample_uuid.u,
                .access_cb = sample_access,
                .flags = BLE_GATT_CHR_F_READ | BLE_GATT_CHR_F_READ_ENC | BLE_GATT_CHR_F_NOTIFY,
                .val_handle = &sample_handle,
            },
            {0},
        },
    },
    {0},
};

static void start_advertising(void)
{
    struct ble_hs_adv_fields fields = {0};
    struct ble_hs_adv_fields response = {0};
    struct ble_gap_adv_params params = {0};
    const char *name = ble_svc_gap_device_name();

    fields.flags = BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP;
    fields.uuids128 = (ble_uuid128_t *)&service_uuid;
    fields.num_uuids128 = 1;
    fields.uuids128_is_complete = 1;
    if (ble_gap_adv_set_fields(&fields) != 0) return;

    response.name = (uint8_t *)name;
    response.name_len = strlen(name);
    response.name_is_complete = 1;
    if (ble_gap_adv_rsp_set_fields(&response) != 0) return;

    params.conn_mode = BLE_GAP_CONN_MODE_UND;
    params.disc_mode = BLE_GAP_DISC_MODE_GEN;
    if (ble_gap_adv_start(own_addr_type, NULL, BLE_HS_FOREVER, &params, gap_event, NULL) == 0) {
        ESP_LOGI(TAG, "Advertising as %s (JustWorks SC Bonding ready)", DEVICE_NAME);
    }
}

static int gap_event(struct ble_gap_event *event, void *arg)
{
    (void)arg;
    switch (event->type) {
    case BLE_GAP_EVENT_CONNECT:
        if (event->connect.status == 0) {
            portENTER_CRITICAL(&state_lock);
            connection_handle = event->connect.conn_handle;
            notify_enabled = false;
            portEXIT_CRITICAL(&state_lock);
            ESP_LOGI(TAG, "Hub connected; handle=%u", connection_handle);
        } else {
            start_advertising();
        }
        return 0;

    case BLE_GAP_EVENT_DISCONNECT:
        ESP_LOGI(TAG, "Hub disconnected (reason=%d); advertising again", event->disconnect.reason);
        portENTER_CRITICAL(&state_lock);
        connection_handle = BLE_HS_CONN_HANDLE_NONE;
        notify_enabled = false;
        portEXIT_CRITICAL(&state_lock);
        start_advertising();
        return 0;

    case BLE_GAP_EVENT_ENC_CHANGE: {
        struct ble_gap_conn_desc desc = {0};
        if (ble_gap_conn_find(event->enc_change.conn_handle, &desc) == 0) {
            ESP_LOGI(TAG, "BLE encryption status=%d enc=%d bonded=%d",
                     event->enc_change.status, (int)desc.sec_state.encrypted, (int)desc.sec_state.bonded);
        }
        return 0;
    }

    case BLE_GAP_EVENT_REPEAT_PAIRING: {
        int bonded_count = 0;
        (void)ble_store_util_count(BLE_STORE_OBJ_TYPE_PEER_SEC, &bonded_count);
        const int64_t up_ms = esp_timer_get_time() / 1000LL;
        if (bonded_count > 0 && up_ms >= 60000LL) {
            ESP_LOGW(TAG, "Rejecting repeat pairing outside 60s boot pairing window");
            return BLE_GAP_REPEAT_PAIRING_IGNORE;
        }
        struct ble_gap_conn_desc desc;
        if (ble_gap_conn_find(event->repeat_pairing.conn_handle, &desc) == 0) {
            (void)ble_store_util_delete_peer(&desc.peer_id_addr);
        }
        return BLE_GAP_REPEAT_PAIRING_RETRY;
    }

    case BLE_GAP_EVENT_SUBSCRIBE:
        if (event->subscribe.attr_handle == sample_handle) {
            portENTER_CRITICAL(&state_lock);
            notify_enabled = event->subscribe.cur_notify != 0;
            portEXIT_CRITICAL(&state_lock);
            ESP_LOGI(TAG, "Notify %s", event->subscribe.cur_notify ? "enabled" : "disabled");
        }
        return 0;

    case BLE_GAP_EVENT_ADV_COMPLETE:
        start_advertising();
        return 0;

    default: return 0;
    }
}

static void on_reset(int reason) { ESP_LOGE(TAG, "NimBLE reset; reason=%d", reason); }
static void on_sync(void) {
    if (ble_hs_util_ensure_addr(0) == 0 && ble_hs_id_infer_auto(0, &own_addr_type) == 0) start_advertising();
}
static void nimble_host_task(void *param) { (void)param; nimble_port_run(); nimble_port_freertos_deinit(); }

static void send_notify_packet(const uint8_t *data, size_t len)
{
    portENTER_CRITICAL(&state_lock);
    uint16_t conn = connection_handle;
    bool subscribed = notify_enabled;
    portEXIT_CRITICAL(&state_lock);
    if (conn == BLE_HS_CONN_HANDLE_NONE || !subscribed) return;

    struct ble_gap_conn_desc desc;
    if (ble_gap_conn_find(conn, &desc) != 0 || !desc.sec_state.encrypted || !desc.sec_state.bonded) return;
    struct os_mbuf *pkt = ble_hs_mbuf_from_flat(data, (uint16_t)len);
    if (pkt != NULL) (void)ble_gatts_notify_custom(conn, sample_handle, pkt);
}

static void sample_task(void *param)
{
    (void)param;
    TickType_t next_wake = xTaskGetTickCount();
    int64_t next_regular_ms = 0, last_fall_notify_ms = -BLE_FALL_NOTIFY_PERIOD_MS;
    int64_t next_diagnostic_ms = 0, burst_until_ms = 0;
    bool was_fall_confirmed = false;
    uint32_t last_diag_seq = 0;

    for (;;) {
        mpu6050_snapshot_t snapshot;
        mpu6050_get_snapshot(&snapshot);
        const int64_t now_ms = esp_timer_get_time() / 1000LL;
        const uint8_t state = payload_state(&snapshot);

        if (lumo_band_should_burst(snapshot.sensor_online, state, snapshot.magnitude_g, snapshot.peak1s_g)) {
            if (burst_until_ms <= now_ms) {
                ESP_LOGW(TAG, "Impact burst mode ON (10 Hz 0x03 stream for %lld ms)", LUMO_BAND_BURST_DURATION_MS);
            }
            burst_until_ms = now_ms + LUMO_BAND_BURST_DURATION_MS;
        }
        const bool burst_active = (now_ms < burst_until_ms) || (state == 2U);
        if (burst_active && next_diagnostic_ms > now_ms + MPU_DIAGNOSTIC_BURST_PERIOD_MS) next_diagnostic_ms = now_ms;

        /* Emit 0x03 diagnostic frame before 0x02 sample telemetry so Hub sets ai_pending prior to IMPACT_WAIT. */
        if (now_ms >= next_diagnostic_ms) {
            if (!burst_active || (snapshot.sample_sequence != last_diag_seq) || !snapshot.sensor_online) {
                uint8_t pkt03[LUMO_BAND_PKT_DIAG_SIZE];
                int64_t sample_age = now_ms - snapshot.sampled_at_ms;
                uint16_t age_ms = (snapshot.sample_sequence == 0) ? UINT16_MAX :
                    (sample_age < 0) ? 0U : (sample_age > UINT16_MAX) ? UINT16_MAX : (uint16_t)sample_age;
                (void)lumo_band_encode_0x03(pkt03, state, (uint16_t)snapshot.sample_sequence,
                                            age_ms, snapshot.accel_raw, snapshot.gyro_raw, snapshot.magnitude_g);
                send_notify_packet(pkt03, sizeof(pkt03));
                last_diag_seq = snapshot.sample_sequence;
            }
            next_diagnostic_ms = now_ms + (burst_active ? MPU_DIAGNOSTIC_BURST_PERIOD_MS : MPU_DIAGNOSTIC_PERIOD_MS);
        }

        const bool fall_confirmed = (state == 3U);
        bool should_send = !fall_confirmed && (now_ms >= next_regular_ms);
        if (fall_confirmed && (!was_fall_confirmed || (now_ms - last_fall_notify_ms) >= BLE_FALL_NOTIFY_PERIOD_MS)) {
            should_send = true;
        }
        if (should_send) {
            uint8_t pkt02[LUMO_BAND_PKT_SAMPLE_SIZE];
            (void)lumo_band_encode_0x02(pkt02, state, snapshot.magnitude_g, snapshot.peak1s_g,
                                        0U, snapshot.steps, BAND_PROTO_BATTERY_PCT);
            portENTER_CRITICAL(&state_lock);
            memcpy(sample_value, pkt02, sizeof(sample_value));
            portEXIT_CRITICAL(&state_lock);
            send_notify_packet(pkt02, sizeof(pkt02));

            ESP_LOGD(TAG, "0x02 st=%s |a|=%.2fg peak=%.2fg steps=%u", payload_state_name(state),
                     (double)snapshot.magnitude_g, (double)snapshot.peak1s_g, (unsigned)snapshot.steps);
            if (fall_confirmed) last_fall_notify_ms = now_ms;
            next_regular_ms = now_ms + BLE_SAMPLE_PERIOD_MS;
        }

        was_fall_confirmed = fall_confirmed;
        vTaskDelayUntil(&next_wake, pdMS_TO_TICKS(100));
    }
}

void app_main(void)
{
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        err = nvs_flash_init();
    }
    ESP_ERROR_CHECK(err);

    vTaskDelay(pdMS_TO_TICKS(1500));
    ESP_LOGI(TAG, "LUMO BAND FW: %s (Zero-button BLE Bond + 10Hz Burst)", BAND_FW_VERSION);
    log_ble_mac();

    err = mpu6050_start();
    if (err != ESP_OK) ESP_LOGW(TAG, "MPU6050 disabled: %s", esp_err_to_name(err));

    ESP_ERROR_CHECK(nimble_port_init());
    ble_hs_cfg.reset_cb = on_reset;
    ble_hs_cfg.sync_cb = on_sync;
    ble_hs_cfg.sm_io_cap = BLE_SM_IO_CAP_NO_IO;
    ble_hs_cfg.sm_bonding = 1;
    ble_hs_cfg.sm_mitm = 0;
    ble_hs_cfg.sm_sc = 1;
    ble_hs_cfg.sm_our_key_dist = BLE_SM_PAIR_KEY_DIST_ENC | BLE_SM_PAIR_KEY_DIST_ID;
    ble_hs_cfg.sm_their_key_dist = BLE_SM_PAIR_KEY_DIST_ENC | BLE_SM_PAIR_KEY_DIST_ID;
    ble_hs_cfg.store_status_cb = ble_store_util_status_rr;
    ble_store_config_init();

    ble_svc_gap_init();
    ble_svc_gatt_init();
    int rc = ble_svc_gap_device_name_set(DEVICE_NAME);
    if (rc == 0) rc = ble_gatts_count_cfg(gatt_services);
    if (rc == 0) rc = ble_gatts_add_svcs(gatt_services);
    if (rc != 0) { ESP_LOGE(TAG, "GATT init failed: %d", rc); return; }

    nimble_port_freertos_init(nimble_host_task);
    if (xTaskCreate(sample_task, "band_samples", 4096, NULL, 5, NULL) != pdPASS) {
        ESP_LOGE(TAG, "Cannot create sample task");
    }
}
