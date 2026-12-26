#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

#include "ble/lumo_band_policy.h"
#include "hw/lumo_hw.h"
#include "hw/lumo_led_rmt.h"
#include "lumo_band_proto.h"
#include "net/lumo_uplink.h"
#include "ota/lumo_ota_policy.h"

static void test_hw_v2_power_and_led_cap(void)
{
    assert(lumo_hw_adc_divider_mv(2100, 100, 100) == 4200U);
    assert(lumo_hw_adc_divider_mv(1700, 100, 100) == 3400U);
    uint32_t spiky[8] = {1700, 1702, 1698, 2900, 1701, 1699, 0, 1700};
    uint32_t med = lumo_hw_median_u32(spiky, 8);
    assert(med >= 1698U && med <= 1702U);
    assert(lumo_hw_median_u32(NULL, 0) == 0U);

    uint8_t prev = 0;
    for (uint32_t mv = 3000; mv <= 4300; mv += 50) {
        uint8_t p = lumo_hw_battery_mv_to_pct(mv);
        assert(p >= prev && p <= 100U);
        prev = p;
    }

    uint8_t halo[3], base[3], eff = 0;
    lumo_led_encode_pattern(LUMO_LED_ALARM_RED, 100, false, halo, base, &eff);
    assert(eff == 40U);
    assert(halo[1] == 102U && halo[0] == 0U && halo[2] == 0U); /* 255 * 40 / 100 */
    assert(base[1] == 102U);
    lumo_led_encode_pattern(LUMO_LED_ALARM_RED, 100, true, halo, base, &eff);
    assert(eff == 100U && halo[1] == 255U);
    lumo_led_encode_pattern(LUMO_LED_IDLE, 70, false, halo, base, &eff);
    assert(eff == 40U && base[0] == 0 && base[1] == 0 && base[2] == 0); /* idle: Base ring off */
    for (int p = 0; p <= (int)LUMO_LED_SELF_TEST; p++) {
        lumo_led_encode_pattern((lumo_led_pattern_t)p, 100, false, halo, base, &eff);
        assert(eff <= LUMO_LED_BATTERY_CAP_PCT);
        for (int c = 0; c < 3; c++) assert(halo[c] <= 102U && base[c] <= 102U);
    }
    printf("PASS: test_hw_v2_power_and_led_cap\n");
}

static void test_lte_uplink_failover_and_strict_tls(void)
{
    lumo_uplink_fsm_t f;
    lumo_uplink_fsm_init(&f, true);
    assert(lumo_uplink_fsm_step(&f, true, false, 1000) == LUMO_UPLINK_ACT_NONE);
    assert(f.active == LUMO_UPLINK_WIFI);
    assert(lumo_uplink_heartbeat_interval_ms(LUMO_UPLINK_WIFI) == 60000U);
    assert(strcmp(lumo_uplink_connection_type_str(f.active), "wifi") == 0);

    /* Wi-Fi drops: no LTE until the 15 s grace passes */
    assert(lumo_uplink_fsm_step(&f, false, false, 10000) == LUMO_UPLINK_ACT_NONE);
    assert(lumo_uplink_fsm_step(&f, false, false, 24999) == LUMO_UPLINK_ACT_NONE);
    assert(lumo_uplink_fsm_step(&f, false, false, 25000) == LUMO_UPLINK_ACT_START_LTE);
    assert(lumo_uplink_fsm_step(&f, false, false, 26000) == LUMO_UPLINK_ACT_NONE);
    assert(lumo_uplink_fsm_step(&f, false, true, 30000) == LUMO_UPLINK_ACT_SWITCH_TO_LTE);
    assert(f.active == LUMO_UPLINK_LTE_4G);
    assert(lumo_uplink_heartbeat_interval_ms(f.active) == 120000U);
    assert(strcmp(lumo_uplink_connection_type_str(f.active), "lte_4g") == 0);

    /* 5 s Wi-Fi blip is ignored; 10 s stable Wi-Fi switches back */
    assert(lumo_uplink_fsm_step(&f, true, true, 40000) == LUMO_UPLINK_ACT_NONE);
    assert(lumo_uplink_fsm_step(&f, false, true, 45000) == LUMO_UPLINK_ACT_NONE);
    assert(f.active == LUMO_UPLINK_LTE_4G);
    assert(lumo_uplink_fsm_step(&f, true, true, 50000) == LUMO_UPLINK_ACT_NONE);
    assert(lumo_uplink_fsm_step(&f, true, true, 59999) == LUMO_UPLINK_ACT_NONE);
    assert(lumo_uplink_fsm_step(&f, true, true, 60000) == LUMO_UPLINK_ACT_SWITCH_TO_WIFI);
    assert(f.active == LUMO_UPLINK_WIFI);

    /* LTE disabled build never requests the modem */
    lumo_uplink_fsm_init(&f, false);
    assert(lumo_uplink_fsm_step(&f, false, false, 0) == LUMO_UPLINK_ACT_NONE);
    assert(lumo_uplink_fsm_step(&f, false, false, 100000) == LUMO_UPLINK_ACT_NONE);

    assert(lumo_lte_csq_to_dbm(0) == -113 && lumo_lte_csq_to_dbm(31) == -51);
    assert(lumo_lte_csq_to_dbm(99) == -120 && lumo_lte_csq_to_dbm(-1) == -120);

    assert(lumo_net_url_is_allowed("https://family.example.com", true));
    assert(!lumo_net_url_is_allowed("http://192.168.1.50:8000", true));
    assert(lumo_net_url_is_allowed("http://192.168.1.50:8000", false));
    assert(!lumo_net_url_is_allowed("https://", true));
    assert(!lumo_net_url_is_allowed("https://bad host", true));
    assert(!lumo_net_url_is_allowed("ftp://x", false));
    assert(lumo_net_ws_url_is_allowed("wss://family.example.com/ws/lumo", true));
    assert(!lumo_net_ws_url_is_allowed("ws://192.168.1.50:8000/ws/lumo", true));
    assert(lumo_net_ws_url_is_allowed("ws://192.168.1.50:8000/ws/lumo", false));
    assert(!LUMO_STRICT_TLS_ENABLED); /* host build mirrors dev profile */
    printf("PASS: test_lte_uplink_failover_and_strict_tls\n");
}

static void test_signed_ota_policy_and_rollback(void)
{
    const char *sha = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    assert(lumo_semver_is_newer("2.1.0-phase3.1", "2.1.1"));
    assert(lumo_semver_is_newer("2.1.0-phase3.1", "2.1.0"));
    assert(!lumo_semver_is_newer("2.1.0", "2.1.0-phase3.1"));
    assert(lumo_semver_is_newer("2.1.0", "2.2.0"));
    assert(lumo_semver_is_newer("2.9.9", "3.0.0"));
    assert(!lumo_semver_is_newer("2.1.0", "2.1.0"));
    assert(!lumo_semver_is_newer("2.1.0", "2.0.9")); /* anti-downgrade */
    assert(!lumo_semver_is_newer("2.1.0", "garbage"));

    lumo_ota_request_t r;
    memset(&r, 0, sizeof(r));
    snprintf(r.url, sizeof(r.url), "https://updates.example.com/lumo-hub-2.2.0.bin");
    snprintf(r.target_version, sizeof(r.target_version), "2.2.0");
    snprintf(r.expected_sha256, sizeof(r.expected_sha256), "%s", sha);
    assert(lumo_ota_validate_request(&r, "2.1.0", true, true));
    assert(!lumo_ota_validate_request(&r, "2.1.0", true, false)); /* not idle (Grace/Alarm) */
    assert(!lumo_ota_validate_request(&r, "2.2.0", true, true));  /* same version */

    lumo_ota_request_t http_req = r;
    snprintf(http_req.url, sizeof(http_req.url), "http://updates.example.com/x.bin");
    assert(!lumo_ota_validate_request(&http_req, "2.1.0", true, true));
    assert(lumo_ota_validate_request(&http_req, "2.1.0", false, true));

    lumo_ota_request_t no_sha = r;
    no_sha.expected_sha256[0] = '\0';
    assert(!lumo_ota_validate_request(&no_sha, "2.1.0", true, true));
    assert(!lumo_ota_validate_request(&no_sha, "2.1.0", false, true));
    assert(lumo_ota_url_host_allowed(r.url, "https://updates.example.com"));
    assert(!lumo_ota_url_host_allowed(r.url, "https://app.luminostech.pro.vn"));
    assert(!lumo_ota_url_host_allowed("https://evil.example/ota.bin", "https://updates.example.com"));
    assert(!lumo_ota_url_host_allowed("https://updates.example.com@evil.example/ota.bin", "https://updates.example.com"));
    lumo_ota_request_t bad_sha = r;
    bad_sha.expected_sha256[10] = 'z';
    assert(!lumo_ota_validate_request(&bad_sha, "2.1.0", false, true));

    lumo_ota_health_t h;
    lumo_ota_health_init(&h, false, 0, 0);
    assert(lumo_ota_health_evaluate(&h, false, false, false, false, 999999) == LUMO_OTA_WAIT);

    lumo_ota_health_init(&h, true, 1000, 180000U);
    assert(lumo_ota_health_evaluate(&h, true, true, true, false, 5000) == LUMO_OTA_WAIT);
    assert(lumo_ota_health_evaluate(&h, true, true, true, true, 6000) == LUMO_OTA_WAIT); /* soak < 30s */
    assert(lumo_ota_health_evaluate(&h, true, true, true, true, 31000) == LUMO_OTA_CONFIRM_VALID);
    lumo_ota_health_mark_confirmed(&h);
    assert(lumo_ota_health_evaluate(&h, false, false, false, false, 999999) == LUMO_OTA_WAIT); /* already confirmed */

    lumo_ota_health_init(&h, true, 1000, 180000U);
    assert(lumo_ota_health_evaluate(&h, false, true, true, true, 1500) == LUMO_OTA_ROLLBACK);
    lumo_ota_health_init(&h, true, 1000, 180000U);
    assert(lumo_ota_health_evaluate(&h, true, false, true, true, 1500) == LUMO_OTA_ROLLBACK);
    lumo_ota_health_init(&h, true, 1000, 180000U);
    assert(lumo_ota_health_evaluate(&h, true, true, false, false, 180999) == LUMO_OTA_WAIT);
    assert(lumo_ota_health_evaluate(&h, true, true, false, false, 181000) == LUMO_OTA_ROLLBACK);
    printf("PASS: test_signed_ota_policy_and_rollback\n");
}

static void test_nrf52840_band_v2_shared_proto(void)
{
    assert(lumo_band_uuid128_matches(LUMO_BAND_SVC_UUID128_LE_BYTES));
    assert(memcmp(LUMO_BAND_SVC_UUID128_LE_BYTES, LUMO_BAND_SVC_UUID128_LE, 16) == 0);
    assert(LUMO_BAND_CHR_UUID128_LE_BYTES[0] == 0xf1 && LUMO_BAND_SVC_UUID128_LE_BYTES[0] == 0xf0);
    assert(lumo_band_name_matches("LUMO Band v2", 12) && lumo_band_name_matches("LUMO-TEST-C3", 12));

    assert(lumo_band_cr2450_mv_to_pct(3000) == 100U);
    assert(lumo_band_cr2450_mv_to_pct(2000) == 0U);
    assert(lumo_band_cr2450_mv_to_pct(2800) == 60U);
    uint8_t prev = 0;
    for (uint32_t mv = 1900; mv <= 3100; mv += 25) {
        uint8_t p = lumo_band_cr2450_mv_to_pct(mv);
        assert(p >= prev);
        prev = p;
    }

    lumo_band_fall_fsm_t f;
    lumo_band_fall_fsm_init(&f);
    uint64_t t = 0;
    assert(lumo_band_fall_fsm_step(&f, true, 1.0f, 2.0f, t, 100) == 0U);
    t += 100;
    assert(lumo_band_fall_fsm_step(&f, true, 4.5f, 120.0f, t, 100) == 1U);
    t += 100;
    assert(lumo_band_fall_fsm_step(&f, true, 0.15f, 1.0f, t, 100) == 0U);
    t += 100;
    assert(lumo_band_fall_fsm_step(&f, true, 4.5f, 120.0f, t, 100) == 2U); /* impact */
    for (int i = 0; i < 49; i++) {
        t += 100;
        assert(lumo_band_fall_fsm_step(&f, true, 1.0f, 2.0f, t, 100) == 2U);
    }
    t += 100;
    assert(lumo_band_fall_fsm_step(&f, true, 1.0f, 2.0f, t, 100) == 3U); /* 5 s still -> confirmed */
    for (int i = 0; i < 4; i++) {
        t += 100;
        assert(lumo_band_fall_fsm_step(&f, true, 2.0f, 80.0f, t, 100) == 3U);
    }
    t += 100;
    assert(lumo_band_fall_fsm_step(&f, true, 2.0f, 80.0f, t, 100) == 0U); /* motion clears alarm */

    /* Impact followed by recovery motion never confirms */
    lumo_band_fall_fsm_init(&f);
    assert(lumo_band_fall_fsm_step(&f, true, 0.15f, 1.0f, 0, 100) == 0U);
    assert(lumo_band_fall_fsm_step(&f, true, 4.5f, 100.0f, 100, 100) == 2U);
    uint8_t st = 2;
    for (int i = 1; i <= 3; i++) st = lumo_band_fall_fsm_step(&f, true, 2.0f, 90.0f, (uint64_t)i * 100, 100);
    assert(st == 1U);
    assert(lumo_band_fall_fsm_step(&f, false, 1.0f, 0.0f, 500, 100) == 4U); /* sensor offline */

    /* End-to-end wire check: band encoders -> Hub decoders */
    uint8_t p02[LUMO_BAND_PKT_SAMPLE_SIZE], p03[LUMO_BAND_PKT_DIAG_SIZE];
    int16_t a[3] = {100, -200, 4096}, g[3] = {131, 0, -131};
    assert(lumo_band_encode_0x02(p02, 3, 1.23f, 4.56f, 0, 4321, 77) == 12U);
    assert(lumo_band_encode_0x03(p03, 3, 0xABCD, 7, a, g, 1.23f) == 20U);
    lumo_band_pkt_0x02_t d2;
    lumo_band_pkt_0x03_t d3;
    assert(lumo_band_decode_0x02(p02, 12, &d2) && d2.state == 3 && d2.steps == 4321 && d2.battery == 77);
    assert(d2.mag_x100 == 123 && d2.peak_x100 == 456 && p02[10] == 0 && p02[11] == 0);
    assert(lumo_band_decode_0x03(p03, 20, &d3) && d3.sequence == 0xABCD && d3.accel_raw[2] == 4096);
    assert(d3.gyro_raw[2] == -131 && d3.mag_x100 == 123);
    printf("PASS: test_nrf52840_band_v2_shared_proto\n");
}

void run_phase3_prod_tests(void)
{
    test_hw_v2_power_and_led_cap();
    test_lte_uplink_failover_and_strict_tls();
    test_signed_ota_policy_and_rollback();
    test_nrf52840_band_v2_shared_proto();
}
