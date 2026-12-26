#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

#include "ble/lumo_band_policy.h"
#include "ble/lumo_band_state.h"
#include "ble/lumo_imu_ai.h"
#include "lumo_band_proto.h"
#include "net/lumo_config_store.h"
#include "net/lumo_event_queue.h"
#include "wifi/lumo_ble_prov_fsm.h"

static void test_ble_sec1_pop_fsm(void)
{
    assert(lumo_ble_prov_validate_pop("7X9P2M4Q"));
    assert(lumo_ble_prov_validate_pop("0000AAAA"));
    assert(!lumo_ble_prov_validate_pop("7x9p2m4q"));
    assert(!lumo_ble_prov_validate_pop("1234567"));
    assert(!lumo_ble_prov_validate_pop("123456789"));
    assert(!lumo_ble_prov_validate_pop("7X9P-M4Q"));
    assert(!lumo_ble_prov_validate_pop(""));
    assert(!lumo_ble_prov_validate_pop(NULL));

    const uint8_t bt_mac[6] = {0x11, 0x22, 0x33, 0x44, 0xAB, 0xCD};
    char svc_name[16];
    lumo_ble_prov_format_service_name(bt_mac, svc_name);
    assert(strcmp(svc_name, "PROV_LUMO_ABCD") == 0);

    lumo_ble_prov_fsm_t fsm;
    lumo_ble_prov_fsm_init(&fsm, 180000U);
    assert(lumo_ble_prov_fsm_start(&fsm, false, "7X9P2M4Q", 1000) == LUMO_PROV_ACT_START_PORTAL_FALLBACK);
    assert(fsm.state == LUMO_PROV_STATE_PORTAL_FALLBACK);

    lumo_ble_prov_fsm_init(&fsm, 180000U);
    assert(lumo_ble_prov_fsm_start(&fsm, true, "bad", 1000) == LUMO_PROV_ACT_START_PORTAL_FALLBACK);
    assert(fsm.state == LUMO_PROV_STATE_PORTAL_FALLBACK);

    /* Happy path: Sec1 Curve25519 + PoP -> Wi-Fi STA handoff */
    lumo_ble_prov_fsm_init(&fsm, 180000U);
    assert(lumo_ble_prov_fsm_start(&fsm, true, "7X9P2M4Q", 1000) == LUMO_PROV_ACT_START_BLE_SEC1);
    assert(fsm.state == LUMO_PROV_STATE_BLE_SEC1_ADV);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_BLE_CONNECTED, 1100) == LUMO_PROV_ACT_NONE);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_SEC1_AUTH_OK, 1200) == LUMO_PROV_ACT_NONE);
    assert(fsm.state == LUMO_PROV_STATE_BLE_SEC1_AUTH_OK);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_CRED_RECV, 1500) == LUMO_PROV_ACT_NONE);
    assert(fsm.state == LUMO_PROV_STATE_WIFI_CONNECTING);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_CRED_SUCCESS, 2500) == LUMO_PROV_ACT_NONE);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_PROV_END, 2600) == LUMO_PROV_ACT_HANDOFF_STA);
    assert(fsm.state == LUMO_PROV_STATE_STA_READY);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_FORCE_PORTAL, 3000) == LUMO_PROV_ACT_NONE);
    assert(fsm.state == LUMO_PROV_STATE_STA_READY);

    /* Retryable Wi-Fi credential failures (2 resets, 3rd falls back to Captive Portal) */
    lumo_ble_prov_fsm_init(&fsm, 180000U);
    assert(lumo_ble_prov_fsm_start(&fsm, true, "7X9P2M4Q", 5000) == LUMO_PROV_ACT_START_BLE_SEC1);
    for (int i = 0; i < 2; i++) {
        assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_CRED_RECV, 5100) == LUMO_PROV_ACT_NONE);
        assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_CRED_FAIL, 5200) == LUMO_PROV_ACT_RESET_PROV_SM);
        assert(fsm.state == LUMO_PROV_STATE_BLE_SEC1_ADV);
    }
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_CRED_RECV, 5500) == LUMO_PROV_ACT_NONE);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_CRED_FAIL, 5600) == LUMO_PROV_ACT_START_PORTAL_FALLBACK);
    assert(fsm.state == LUMO_PROV_STATE_PORTAL_FALLBACK);

    /* Wrong PoP brute-force guard (5 auth failures -> reset Sec1 session, NO SoftAP downgrade) */
    lumo_ble_prov_fsm_init(&fsm, 180000U);
    assert(lumo_ble_prov_fsm_start(&fsm, true, "7X9P2M4Q", 10000) == LUMO_PROV_ACT_START_BLE_SEC1);
    for (int i = 0; i < 4; i++) {
        assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_SEC1_AUTH_FAIL, 10100) == LUMO_PROV_ACT_NONE);
    }
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_SEC1_AUTH_FAIL, 10200) == LUMO_PROV_ACT_RESET_PROV_SM);
    assert(fsm.state == LUMO_PROV_STATE_BLE_SEC1_ADV);

    /* 180s provisioning timeout fallback + Captive Portal IP recovery */
    lumo_ble_prov_fsm_init(&fsm, 180000U);
    assert(lumo_ble_prov_fsm_start(&fsm, true, "7X9P2M4Q", 1000) == LUMO_PROV_ACT_START_BLE_SEC1);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_TICK, 180999) == LUMO_PROV_ACT_NONE);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_TICK, 181000) == LUMO_PROV_ACT_START_PORTAL_FALLBACK);
    assert(fsm.state == LUMO_PROV_STATE_PORTAL_FALLBACK);
    assert(lumo_ble_prov_fsm_step(&fsm, LUMO_PROV_EV_STA_GOT_IP, 195000) == LUMO_PROV_ACT_HANDOFF_STA);
    assert(fsm.state == LUMO_PROV_STATE_STA_READY);
    printf("PASS: test_ble_sec1_pop_fsm\n");
}

static void test_whitelist_bonding_sm(void)
{
    lumo_band_slots_init();
    const uint8_t mac1[6]  = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x01};
    const uint8_t mac2[6]  = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x02};
    const uint8_t mac3[6]  = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x03};
    const uint8_t rogue[6] = {0xDE, 0xAD, 0xBE, 0xEF, 0x00, 0x01};

    lumo_band_whitelist_entry_t wl[2] = {
        {.slot = 1, .wear_mode = LUMO_WEAR_WRIST_BAND, .active = true},
        {.slot = 2, .wear_mode = LUMO_WEAR_CHEST_PENDANT, .active = true},
    };
    memcpy(wl[0].mac, mac1, 6);
    memcpy(wl[1].mac, mac2, 6);
    assert(band_slots_apply_whitelist(wl, 2) == 0x03U);
    assert(g_band_slots[0].whitelisted && g_band_slots[1].whitelisted);

    lumo_ble_slot_sec_t sec0, sec1;
    lumo_ble_sec_reset(&sec0);
    lumo_ble_sec_reset(&sec1);

    /* Non-whitelisted rogue MAC rejected immediately */
    assert(lumo_ble_sec_on_connect(&sec0, rogue, g_band_slots[0].mac,
                                   g_band_slots[0].whitelisted, true) == LUMO_BLE_SEC_ACT_DISCONNECT);
    assert(sec0.state == LUMO_BLE_SEC_FAILED);

    /* Whitelisted Slot 0 with bonding required: unbonded notify must be blocked */
    lumo_ble_sec_reset(&sec0);
    assert(lumo_ble_sec_on_connect(&sec0, mac1, g_band_slots[0].mac,
                                   g_band_slots[0].whitelisted, true) == LUMO_BLE_SEC_ACT_INITIATE_SECURITY);
    assert(sec0.state == LUMO_BLE_SEC_PAIRING);
    assert(!lumo_ble_sec_can_accept_notify(&sec0, 0, g_band_slots[0].mac, g_band_slots[0].whitelisted, true));

    /* Encrypted without bonded flag when bonding is required -> reject */
    assert(lumo_ble_sec_on_enc_change(&sec0, 0, true, false, true) == LUMO_BLE_SEC_ACT_DISCONNECT);
    assert(sec0.state == LUMO_BLE_SEC_FAILED);

    /* Proper encrypted + bonded + GATT CCCD subscribed -> allow notifications */
    lumo_ble_sec_reset(&sec0);
    assert(lumo_ble_sec_on_connect(&sec0, mac1, g_band_slots[0].mac,
                                   g_band_slots[0].whitelisted, true) == LUMO_BLE_SEC_ACT_INITIATE_SECURITY);
    assert(lumo_ble_sec_on_enc_change(&sec0, 0, true, true, true) == LUMO_BLE_SEC_ACT_START_GATT);
    assert(!lumo_ble_sec_can_accept_notify(&sec0, 0, g_band_slots[0].mac, g_band_slots[0].whitelisted, true));
    lumo_ble_sec_on_gatt_ready(&sec0);
    assert(lumo_ble_sec_can_accept_notify(&sec0, 0, g_band_slots[0].mac, g_band_slots[0].whitelisted, true));

    /* Dev unbonded mode allows whitelisted Slot 1 after GATT ready, still blocks rogue MAC */
    assert(lumo_ble_sec_on_connect(&sec1, mac2, g_band_slots[1].mac,
                                   g_band_slots[1].whitelisted, false) == LUMO_BLE_SEC_ACT_START_GATT);
    lumo_ble_sec_on_gatt_ready(&sec1);
    assert(lumo_ble_sec_can_accept_notify(&sec1, 1, g_band_slots[1].mac, g_band_slots[1].whitelisted, false));

    /* Whitelist swap on Slot 0 invalidates old mac1 & leaves Slot 1 untouched */
    memcpy(wl[0].mac, mac3, 6);
    assert(band_slots_apply_whitelist(wl, 2) == 0x01U);
    assert(!lumo_ble_sec_can_accept_notify(&sec0, 0, g_band_slots[0].mac, g_band_slots[0].whitelisted, true));
    assert(lumo_ble_sec_can_accept_notify(&sec1, 1, g_band_slots[1].mac, g_band_slots[1].whitelisted, false));

    lumo_ble_sec_on_disconnect(&sec1);
    assert(sec1.state == LUMO_BLE_SEC_DISCONNECTED && !sec1.gatt_ready);
    assert(!lumo_ble_unbonded_connect_allowed(false, -60, true));
    assert(lumo_ble_unbonded_connect_allowed(false, -50, true));
    assert(lumo_ble_unbonded_connect_allowed(true, -80, true));
    printf("PASS: test_whitelist_bonding_sm\n");
}

static void test_near_field_pair_rssi(void)
{
    assert(lumo_band_name_matches("LUMO-TEST-C3", 12));
    assert(lumo_band_name_matches("LUMO Band v2", 12));
    assert(lumo_band_name_matches("LUMO-BAND", 9));
    assert(!lumo_band_name_matches("UNKNOWN-BLE", 11));
    assert(lumo_band_uuid128_matches(LUMO_BAND_SVC_UUID128_LE));

    lumo_pair_session_t sess;
    lumo_pair_session_init(&sess);
    assert(!lumo_pair_session_start(&sess, 1000, 60000, -1)); /* 2 bands already paired */
    assert(lumo_pair_session_start(&sess, 1000, 60000, 0));

    lumo_ble_adv_info_t weak = {
        .mac = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x05},
        .rssi_dbm = -55,
        .name = "LUMO-TEST-C3",
        .name_len = 12,
    };
    lumo_band_discovered_t out;
    assert(!lumo_pair_session_evaluate_adv(&sess, &weak, false, 1500, &out));

    lumo_ble_adv_info_t wrong_name = {
        .mac = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x06},
        .rssi_dbm = -35,
        .name = "OTHER-TAG",
        .name_len = 9,
    };
    assert(!lumo_pair_session_evaluate_adv(&sess, &wrong_name, false, 1600, &out));

    lumo_ble_adv_info_t near_band = {
        .mac = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x05},
        .rssi_dbm = -54,
        .name = "LUMO Band v2",
        .name_len = 12,
    };
    assert(!lumo_pair_session_evaluate_adv(&sess, &near_band, true, 1700, &out)); /* already whitelisted */
    assert(lumo_pair_session_evaluate_adv(&sess, &near_band, false, 1800, &out));
    assert(strcmp(out.mac_str, "AA:BB:CC:DD:EE:05") == 0);
    assert(out.suggested_slot == 1U && strcmp(out.device_name, "LUMO Band v2") == 0);
    assert(!lumo_pair_session_is_active(&sess, 1801));

    /* Nameless adv carrying exact Lumo 128-bit service UUID still pairs & respects 60s expiry */
    assert(lumo_pair_session_start(&sess, 10000, 60000, 1));
    lumo_ble_adv_info_t uuid_only = {
        .mac = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x07},
        .rssi_dbm = -45,
        .has_lumo_svc_uuid = true,
    };
    assert(!lumo_pair_session_evaluate_adv(&sess, &uuid_only, false, 70000, &out)); /* expired at 70000 */
    assert(lumo_pair_session_start(&sess, 80000, 60000, 1));
    assert(lumo_pair_session_evaluate_adv(&sess, &uuid_only, false, 81000, &out));
    assert(out.suggested_slot == 2U && strcmp(out.device_name, "LUMO Band v2") == 0);

    lumo_queued_event_t ev = {
        .kind = LUMO_QEV_BAND_DISCOVERED,
        .event_uuid = "42345678-1234-4234-8234-123456789abc",
        .occurred_at = 1795582850LL,
        .created_uptime_ms = 5000ULL,
        .band_slot = out.suggested_slot,
        .band_rssi_dbm = out.rssi_dbm,
    };
    snprintf(ev.band_mac, sizeof(ev.band_mac), "%s", out.mac_str);
    snprintf(ev.band_name, sizeof(ev.band_name), "%s", out.device_name);
    char json[384];
    assert(lumo_event_queue_format_json(&ev, 5000ULL, json, sizeof(json)));
    assert(strstr(json, "\"type\":\"band_discovered\"") != NULL);
    assert(strstr(json, "\"ble_mac\":\"AA:BB:CC:DD:EE:07\"") != NULL);
    assert(strstr(json, "\"qr_payload\":\"LUMOBAND:AA:BB:CC:DD:EE:07\"") != NULL);
    printf("PASS: test_near_field_pair_rssi\n");
}

static void test_band_packet_codec_and_dual_slot_ai(void)
{
    lumo_band_slots_init();
    lumo_band_whitelist_entry_t wl[2] = {
        {.slot = 1, .mac = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x01}, .wear_mode = LUMO_WEAR_WRIST_BAND, .active = true},
        {.slot = 2, .mac = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x02}, .wear_mode = LUMO_WEAR_CHEST_PENDANT, .active = true},
    };
    assert(band_slots_apply_whitelist(wl, 2) == 0x03U);

    lumo_band_step_detector_t step_det;
    lumo_band_step_init(&step_det);
    uint16_t prev_steps = 0;

    for (int t = 0; t < LUMO_AI_WINDOW_LEN; t++) {
        /* Slot 0: walking motion decoded via lumo-band 0x02 + 0x03 wire codecs */
        float walk_mag = 1.00f + 0.34f * sinf((float)t * 0.90f);
        float wax = 0.15f * cosf((float)t * 0.85f);
        float way = 0.05f * sinf((float)t * 0.85f);
        float waz = walk_mag;
        int16_t a0[3] = {(int16_t)lroundf(wax * 4096.0f), (int16_t)lroundf(way * 4096.0f), (int16_t)lroundf(waz * 4096.0f)};
        int16_t g0[3] = {(int16_t)lroundf(15.0f * 131.0f), (int16_t)lroundf(-12.0f * 131.0f), (int16_t)lroundf(8.0f * 131.0f)};
        uint16_t steps = lumo_band_step_update(&step_det, true, walk_mag, (uint64_t)t * 100ULL);
        assert(steps >= prev_steps);
        prev_steps = steps;

        uint8_t raw02[12], raw03_w[20];
        assert(lumo_band_encode_0x02(raw02, BAND_STATE_MOVE, walk_mag, 1.34f, 0U, steps, 92U) == 12U);
        assert(lumo_band_encode_0x03(raw03_w, BAND_STATE_MOVE, (uint16_t)(t + 1), 10U, a0, g0, walk_mag) == 20U);

        lumo_band_pkt_0x02_t d02;
        lumo_band_pkt_0x03_t d03_w;
        assert(lumo_band_decode_0x02(raw02, sizeof(raw02), &d02));
        assert(lumo_band_decode_0x03(raw03_w, sizeof(raw03_w), &d03_w));
        assert(d02.steps == steps && d02.battery == 92U);
        band_slot_update_telemetry(0, d02.state, d02.heart_rate, d02.steps, d02.battery, d02.mag_x100, d02.peak_x100, (uint64_t)t * 100ULL);
        lumo_ai_slot_push_raw_mpu6050(0, d03_w.accel_raw[0], d03_w.accel_raw[1], d03_w.accel_raw[2],
                                      d03_w.gyro_raw[0], d03_w.gyro_raw[1], d03_w.gyro_raw[2], (uint64_t)t * 100ULL);

        /* Slot 1: hard fall 10 Hz burst decoded via lumo-band 0x03 wire codec */
        float fj = (float)((t % 3) - 1) * 0.03f;
        float fgj = ((t % 2 == 0) ? 1.0f : -1.0f) * 4.0f;
        float fx = fj * 0.5f, fy = fj * 0.5f, fz = 1.0f + fj;
        float fgx = 1.2f + fgj, fgy = -0.8f + fgj * 0.6f, fgz = 0.4f - fgj * 0.5f;
        if (t >= 8 && t <= 10) { fx = 0.18f; fz = 0.28f; fgx = 140.0f; fgy = 95.0f; }
        else if (t == 11) { fx = 4.5f; fy = 1.8f; fz = 2.7f; fgx = 175.0f; }
        else if (t == 12) { fx = 2.9f; fy = 1.2f; fz = 1.6f; fgx = 105.0f; }
        else if (t >= 14) {
            fx = 0.99f + 0.015f * sinf((float)t * 0.4f); fy = 0.08f; fz = 0.09f;
            fgx = 1.2f + ((t % 2 == 0) ? 2.1f : -1.9f);
            fgy = -0.8f + ((t % 3 == 0) ? 1.7f : -1.5f);
            fgz = 0.4f + ((t % 2 == 0) ? 0.9f : -0.8f);
        }
        float fmag = sqrtf(fx * fx + fy * fy + fz * fz);
        if (t == 11) assert(lumo_band_should_burst(true, BAND_STATE_IMPACT_WAIT, fmag, fmag));
        int16_t a1[3] = {(int16_t)lroundf(fx * 4096.0f), (int16_t)lroundf(fy * 4096.0f), (int16_t)lroundf(fz * 4096.0f)};
        int16_t g1[3] = {(int16_t)lroundf(fgx * 131.0f), (int16_t)lroundf(fgy * 131.0f), (int16_t)lroundf(fgz * 131.0f)};
        uint8_t raw03_f[20];
        assert(lumo_band_encode_0x03(raw03_f, (t >= 11 ? 2U : 0U), (uint16_t)(t + 1), 5U, a1, g1, fmag) == 20U);
        lumo_band_pkt_0x03_t d03_f;
        assert(lumo_band_decode_0x03(raw03_f, sizeof(raw03_f), &d03_f));
        lumo_ai_slot_push_raw_mpu6050(1, d03_f.accel_raw[0], d03_f.accel_raw[1], d03_f.accel_raw[2],
                                      d03_f.gyro_raw[0], d03_f.gyro_raw[1], d03_f.gyro_raw[2], (uint64_t)t * 100ULL);
    }

    assert(g_band_slots[0].steps >= 3U);
    lumo_ai_dual_result_t r0, r1;
    assert(lumo_ai_slot_evaluate_ring(0, &r0) && lumo_ai_slot_evaluate_ring(1, &r1));
    assert(r0.final_class == LUMO_AI_CLASS_NORMAL_ADL && r0.should_suppress_alarm);
    assert(r1.final_class == LUMO_AI_CLASS_CRITICAL_FALL && r1.should_trigger_voice_check);

    /* C-FW-5: active 0x03 diagnostic stream defers 0x02 IMPACT_WAIT latching until AI evaluates */
    int16_t diag_a[3] = {0, 0, 4096}, diag_g[3] = {0, 0, 0};
    band_slots_clear_all_pending_falls();
    g_band_slots[0].ai_pending = false;
    g_band_slots[0].ai_suppressed = false;
    band_slot_update_diagnostic(0, BAND_STATE_IMPACT_WAIT, 1U, 10U, diag_a, diag_g, 120U, 5000ULL);
    band_slot_update_telemetry(0, BAND_STATE_IMPACT_WAIT, 0U, 10U, 90U, 120U, 250U, 5050ULL);
    assert(!g_band_slots[0].pending_fall && g_band_slots[0].ai_pending);
    band_slots_clear_all_pending_falls();
    band_slot_update_telemetry(0, BAND_STATE_FALL_CONFIRMED, 0U, 10U, 90U, 100U, 250U, 10000ULL);
    assert(g_band_slots[0].pending_fall && g_band_slots[0].pending_fall_is_critical);
    band_slots_clear_all_pending_falls();
    printf("PASS: test_band_packet_codec_and_dual_slot_ai (steps=%u)\n", (unsigned)g_band_slots[0].steps);
}

void run_phase2_ble_tests(void)
{
    test_ble_sec1_pop_fsm();
    test_whitelist_bonding_sm();
    test_near_field_pair_rssi();
    test_band_packet_codec_and_dual_slot_ai();
}
