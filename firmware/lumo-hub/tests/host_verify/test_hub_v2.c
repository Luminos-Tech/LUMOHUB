#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "ble/lumo_band_policy.h"
#include "ble/lumo_band_state.h"
#include "ble/lumo_imu_ai.h"
#include "button/lumo_gesture.h"
#include "hw/lumo_hw.h"
#include "net/lumo_config_store.h"
#include "net/lumo_event_queue.h"
#include "net/lumo_hmac.h"
#include "net/lumo_wav_verify.h"
#include "storage/lumo_storage.h"

void run_phase2_ble_tests(void);
void run_phase3_prod_tests(void);

static void make_wav_44(uint8_t *out, uint32_t sr, const uint8_t *pcm, uint32_t pcm_len)
{
    uint32_t riff_sz = pcm_len + 36U;
    uint32_t byte_rate = sr * 2U;
    memcpy(out, "RIFF", 4);
    out[4] = (uint8_t)(riff_sz); out[5] = (uint8_t)(riff_sz >> 8);
    out[6] = (uint8_t)(riff_sz >> 16); out[7] = (uint8_t)(riff_sz >> 24);
    memcpy(out + 8, "WAVEfmt ", 8);
    out[16] = 16; out[17] = 0; out[18] = 0; out[19] = 0;
    out[20] = 1;  out[21] = 0; /* PCM */
    out[22] = 1;  out[23] = 0; /* mono */
    out[24] = (uint8_t)(sr); out[25] = (uint8_t)(sr >> 8);
    out[26] = (uint8_t)(sr >> 16); out[27] = (uint8_t)(sr >> 24);
    out[28] = (uint8_t)(byte_rate); out[29] = (uint8_t)(byte_rate >> 8);
    out[30] = (uint8_t)(byte_rate >> 16); out[31] = (uint8_t)(byte_rate >> 24);
    out[32] = 2; out[33] = 0;
    out[34] = 16; out[35] = 0;
    memcpy(out + 36, "data", 4);
    out[40] = (uint8_t)(pcm_len); out[41] = (uint8_t)(pcm_len >> 8);
    out[42] = (uint8_t)(pcm_len >> 16); out[43] = (uint8_t)(pcm_len >> 24);
    memcpy(out + 44, pcm, pcm_len);
}

static void test_storage_profiles(void)
{
    lumo_storage_profile_t dev, prod;
    lumo_storage_profile_for_size(0x270000U, &dev);
    assert(!dev.is_prod_16mb);
    assert(strcmp(dev.codec_name, "pcm_16k") == 0);
    assert(strcmp(dev.audio_capability, "audio_16k") == 0);
    assert(dev.max_duration_sec == 15U && dev.max_pcm_bytes == 480000U);

    lumo_storage_profile_for_size(0x9E0000U, &prod);
    assert(prod.is_prod_16mb);
    assert(strcmp(prod.codec_name, "pcm_24k") == 0);
    assert(strcmp(prod.audio_capability, "audio_24k") == 0);
    assert(prod.max_duration_sec == 30U && prod.max_pcm_bytes == 1440000U);

    assert(lumo_storage_voice_slot_from_key("greeting") == LUMO_VOICE_SLOT_GREETING);
    assert(lumo_storage_voice_slot_from_key("health") == LUMO_VOICE_SLOT_HEALTH);
    assert(lumo_storage_voice_slot_from_key("checkin") == LUMO_VOICE_SLOT_CHECKIN);
    assert(lumo_storage_voice_slot_from_key("medicine") == LUMO_VOICE_SLOT_MEDICINE);
    assert(lumo_storage_voice_slot_from_key("../evil") == LUMO_VOICE_SLOT_INVALID);
    assert(lumo_storage_voice_slot_from_key(NULL) == LUMO_VOICE_SLOT_INVALID);

    assert(lumo_storage_validate_voice_params(&dev, 16000, 480000));
    assert(!lumo_storage_validate_voice_params(&dev, 24000, 480000)); /* 4MB profile max 16kHz */
    assert(!lumo_storage_validate_voice_params(&dev, 16000, 480002));
    assert(!lumo_storage_validate_voice_params(&dev, 16000, 10000)); /* < 500ms */
    assert(lumo_storage_validate_voice_params(&prod, 24000, 1440000));

    lumo_storage_set_root_for_test("/tmp/lumo_littlefs_test");
    assert(lumo_storage_init() == ESP_OK);

    char tmp_path[128], wav_path[128];
    assert(lumo_storage_voice_tmp_path(LUMO_VOICE_SLOT_MEDICINE, tmp_path, sizeof(tmp_path)));
    assert(lumo_storage_voice_path(LUMO_VOICE_SLOT_MEDICINE, wav_path, sizeof(wav_path)));

    uint8_t pcm[32000];
    for (size_t i = 0; i < sizeof(pcm); i++) pcm[i] = (uint8_t)(i & 0xFF);
    uint8_t *wav = malloc(44 + sizeof(pcm));
    assert(wav != NULL);
    make_wav_44(wav, 16000, pcm, sizeof(pcm));

    char pcm_sha[65];
    lumo_hmac_sha256_bytes(pcm, sizeof(pcm), pcm_sha);
    FILE *fp = fopen(tmp_path, "wb");
    assert(fp != NULL);
    assert(fwrite(wav, 1, 44 + sizeof(pcm), fp) == 44 + sizeof(pcm));
    fclose(fp);
    free(wav);

    assert(lumo_storage_voice_commit_tmp(LUMO_VOICE_SLOT_MEDICINE, pcm_sha) == ESP_OK);
    assert(lumo_storage_voice_has_sha(LUMO_VOICE_SLOT_MEDICINE, pcm_sha));
    assert(lumo_wav_verify_file_sha256(wav_path, pcm_sha, NULL));
    assert(!lumo_wav_verify_file_sha256(wav_path,
        "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", NULL));
    assert(lumo_storage_voice_delete(LUMO_VOICE_SLOT_MEDICINE) == ESP_OK);
    assert(!lumo_storage_voice_exists(LUMO_VOICE_SLOT_MEDICINE));

    lumo_wav_stream_verifier_t ab;
    lumo_wav_verifier_init(&ab, &dev);
    lumo_wav_verifier_abort(&ab);
    assert(ab.failed && ab.finished);
    printf("PASS: test_storage_profiles\n");
}

static void test_gpio42_gestures(void)
{
    lumo_gesture_fsm_t fsm;
    lumo_gesture_init(&fsm);

    /* 1) Short press 150ms without pair mode -> immediate check-in */
    assert(lumo_gesture_step(&fsm, true, 1000, LUMO_MODE_IDLE, false) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, false, 1150, LUMO_MODE_IDLE, false) == LUMO_GESTURE_SHORT_CHECKIN);

    /* 2) Deadband 650ms -> NONE */
    assert(lumo_gesture_step(&fsm, true, 2000, LUMO_MODE_IDLE, false) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, false, 2650, LUMO_MODE_IDLE, false) == LUMO_GESTURE_NONE);

    /* 3) Voice 700ms..4500ms */
    assert(lumo_gesture_step(&fsm, true, 3000, LUMO_MODE_IDLE, false) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, true, 3700, LUMO_MODE_IDLE, false) == LUMO_GESTURE_VOICE_START);
    assert(lumo_gesture_step(&fsm, false, 4900, LUMO_MODE_IDLE, false) == LUMO_GESTURE_VOICE_STOP_AND_SEND);

    /* 4) Hold past 4500ms -> abort voice, keep holding to 5000ms -> SOS, release -> NONE */
    assert(lumo_gesture_step(&fsm, true, 10000, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, true, 10700, LUMO_MODE_IDLE, true) == LUMO_GESTURE_VOICE_START);
    assert(lumo_gesture_step(&fsm, true, 14550, LUMO_MODE_IDLE, true) == LUMO_GESTURE_VOICE_ABORT);
    assert(lumo_gesture_step(&fsm, true, 15000, LUMO_MODE_IDLE, true) == LUMO_GESTURE_SOS_TRIGGER);
    assert(lumo_gesture_step(&fsm, false, 15200, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);

    /* 5) Grace period cancel >= 50ms */
    assert(lumo_gesture_step(&fsm, true, 20000, LUMO_MODE_GRACE_PERIOD, false) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, true, 20060, LUMO_MODE_GRACE_PERIOD, false) == LUMO_GESTURE_CANCEL_GRACE);
    assert(lumo_gesture_step(&fsm, false, 20100, LUMO_MODE_GRACE_PERIOD, false) == LUMO_GESTURE_NONE);

    /* 6) Red alarm: 300ms tap ignored, >= 2000ms mutes locally */
    assert(lumo_gesture_step(&fsm, true, 30000, LUMO_MODE_ALARM_RED, false) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, false, 30300, LUMO_MODE_ALARM_RED, false) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, true, 31000, LUMO_MODE_ALARM_RED, false) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, true, 33000, LUMO_MODE_ALARM_RED, false) == LUMO_GESTURE_MUTE_ALARM_LOCAL);
    assert(lumo_gesture_step(&fsm, false, 33100, LUMO_MODE_ALARM_RED, false) == LUMO_GESTURE_NONE);

    /* 7) Triple click within 1.5s when allow_band_pair=true */
    assert(lumo_gesture_step(&fsm, true, 40000, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, false, 40120, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, true, 40250, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, false, 40370, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, true, 40500, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, false, 40620, LUMO_MODE_IDLE, true) == LUMO_GESTURE_TRIPLE_CLICK_PAIR);

    /* Single click with allow_band_pair=true falls back to SHORT_CHECKIN after gap */
    assert(lumo_gesture_step(&fsm, true, 50000, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, false, 50100, LUMO_MODE_IDLE, true) == LUMO_GESTURE_NONE);
    assert(lumo_gesture_step(&fsm, false, 50600, LUMO_MODE_IDLE, true) == LUMO_GESTURE_SHORT_CHECKIN);
    printf("PASS: test_gpio42_gestures\n");
}

static void test_ai_slots_isolation(void)
{
    lumo_band_slots_init();
    const uint8_t mac1[6] = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x01};
    const uint8_t mac2[6] = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x02};
    const uint8_t mac3[6] = {0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0x03};

    lumo_band_whitelist_entry_t wl[2] = {
        {.slot = 1, .wear_mode = LUMO_WEAR_WRIST_BAND, .active = true},
        {.slot = 2, .wear_mode = LUMO_WEAR_CHEST_PENDANT, .active = true},
    };
    memcpy(wl[0].mac, mac1, 6);
    memcpy(wl[1].mac, mac2, 6);
    assert(band_slots_apply_whitelist(wl, 2) == 0x03U);

    /* Interleave 30 walking samples in slot 0 and 30 hard-fall samples in slot 1 */
    for (int t = 0; t < LUMO_AI_WINDOW_LEN; t++) {
        float jitter = (float)((t % 3) - 1) * 0.18f;
        float gj = ((t % 2 == 0) ? 1.0f : -1.0f) * 18.0f;
        lumo_ai_slot_push_sample(0, 0.15f * cosf((float)t * 0.85f), jitter * 0.5f,
                                 1.0f + 0.28f * sinf((float)t * 0.85f),
                                 1.2f + gj, -0.8f + gj * 0.6f, 0.4f - gj * 0.5f, (uint64_t)t * 100U);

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
        lumo_ai_slot_push_sample(1, fx, fy, fz, fgx, fgy, fgz, (uint64_t)t * 100U + 10U);
    }

    assert(lumo_ai_slot_buffer_ready(0) && lumo_ai_slot_buffer_ready(1));
    lumo_ai_dual_result_t r0, r1;
    assert(lumo_ai_slot_evaluate_ring(0, &r0));
    assert(lumo_ai_slot_evaluate_ring(1, &r1));
    assert(r0.final_class == LUMO_AI_CLASS_NORMAL_ADL && r0.should_suppress_alarm);
    assert(r1.final_class == LUMO_AI_CLASS_CRITICAL_FALL && r1.should_trigger_voice_check);
    assert(strstr(r0.commentary, "[AI|Vong tay]") != NULL);
    assert(strstr(r1.commentary, "[AI|Day chuyen]") != NULL);

    /* Reassign slot 2 MAC -> must reset g_ai_slots[1] without touching g_ai_slots[0] */
    memcpy(wl[1].mac, mac3, 6);
    assert(band_slots_apply_whitelist(wl, 2) == 0x02U);
    assert(lumo_ai_slot_buffer_count(0) == LUMO_AI_WINDOW_LEN);
    assert(lumo_ai_slot_buffer_count(1) == 0);

    uint8_t nimble_le[6] = {0x01, 0xEE, 0xDD, 0xCC, 0xBB, 0xAA};
    uint8_t parsed[6], from_nimble[6];
    char mac_str[18];
    assert(lumo_ble_mac_parse("AA:BB:CC:DD:EE:01", parsed));
    lumo_ble_mac_from_nimble(nimble_le, from_nimble);
    assert(memcmp(parsed, from_nimble, 6) == 0);
    lumo_ble_mac_format(from_nimble, mac_str);
    assert(strcmp(mac_str, "AA:BB:CC:DD:EE:01") == 0);

    lumo_ai_run_self_test();
    printf("PASS: test_ai_slots_isolation\n");
}

static void test_queue_config_hw(void)
{
    lumo_event_queue_init("/tmp/lumo_littlefs_test/event_queue.bin");
    lumo_event_queue_clear();

    /* Push 1 critical safety event + 31 checkins, then push 1 more checkin -> safety must survive */
    lumo_queued_event_t sos = {
        .kind = LUMO_QEV_SAFETY,
        .occurred_at = 0,
        .created_uptime_ms = 1000,
        .safety_kind = LUMO_SAFETY_SOS_BUTTON,
        .ai_class = -1,
        .ai_conf_pct = -1,
    };
    lumo_hmac_generate_uuid_v4(sos.event_uuid);
    assert(lumo_event_queue_push(&sos));

    for (int i = 0; i < 32; i++) {
        lumo_queued_event_t ci = {
            .kind = LUMO_QEV_CHECKIN,
            .occurred_at = 1795582800 + i,
            .created_uptime_ms = 2000 + (uint64_t)i,
        };
        snprintf(ci.source, sizeof(ci.source), "hub_button");
        lumo_hmac_generate_uuid_v4(ci.event_uuid);
        assert(lumo_event_queue_push(&ci));
    }
    assert(lumo_event_queue_count() == LUMO_EVENT_QUEUE_CAP);

    lumo_queued_event_t head;
    assert(lumo_event_queue_peek(&head));
    assert(head.kind == LUMO_QEV_SAFETY && strcmp(head.event_uuid, sos.event_uuid) == 0);

    /* Reload from disk and verify persistence */
    lumo_event_queue_init("/tmp/lumo_littlefs_test/event_queue.bin");
    assert(lumo_event_queue_count() == LUMO_EVENT_QUEUE_CAP);
    assert(lumo_event_queue_pop(&head) && head.kind == LUMO_QEV_SAFETY);

    lumo_queued_event_t esc_ev = {
        .kind = LUMO_QEV_BAND_DISCOVERED,
        .event_uuid = "52345678-1234-4234-8234-123456789abc",
        .occurred_at = 1795582830LL,
        .created_uptime_ms = 17000ULL,
        .band_slot = 1,
        .band_rssi_dbm = -44,
        .band_mac = "AA:BB:CC:DD:EE:09",
        .band_name = "LUMO\"Band\\v2",
    };
    char esc_json[320];
    assert(lumo_event_queue_format_json(&esc_ev, 17500ULL, esc_json, sizeof(esc_json)));
    assert(strstr(esc_json, "LUMO\\\"Band\\\\v2") != NULL);

    /* Quiet hours + LED battery cap */
    assert(lumo_is_quiet_hours_active(true, 21 * 60 + 30, 6 * 60, 23 * 60));
    assert(lumo_is_quiet_hours_active(true, 21 * 60 + 30, 6 * 60, 5 * 60 + 59));
    assert(!lumo_is_quiet_hours_active(true, 21 * 60 + 30, 6 * 60, 12 * 60));
    assert(!lumo_is_quiet_hours_active(false, 21 * 60 + 30, 6 * 60, 23 * 60));

    char ws_url[128];
    assert(lumo_derive_ws_url("https://family.example.com/", ws_url, sizeof(ws_url)));
    assert(strcmp(ws_url, "wss://family.example.com/ws/lumo") == 0);
    assert(lumo_derive_ws_url("http://192.168.1.50:8000", ws_url, sizeof(ws_url)));
    assert(strcmp(ws_url, "ws://192.168.1.50:8000/ws/lumo") == 0);

    assert(lumo_hw_effective_led_brightness(90, false) == 40U);
    assert(lumo_hw_effective_led_brightness(30, false) == 30U);
    assert(lumo_hw_effective_led_brightness(90, true) == 90U);
    assert(lumo_hw_battery_mv_to_pct(4200) == 100U);
    assert(lumo_hw_battery_mv_to_pct(3200) == 0U);
    printf("PASS: test_queue_config_hw\n");
}

static int emit_vectors(void)
{
    const char *secret_hex = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    uint8_t secret[32];
    assert(lumo_hmac_hex_to_bytes(secret_hex, secret, 32));

    lumo_hmac_headers_t h_ws, h_aud, h_tel, h_vlist, h_vaud;
    assert(lumo_hmac_sign_bytes(secret, "LH2-SIMTEST1", "GET", "/ws/lumo",
                                1795582800LL, "nonce_ws_12345678", (const uint8_t *)"", 0, &h_ws));
    const char *aud_body = "RIFF_FAKE_WAV_BODY";
    assert(lumo_hmac_sign_bytes(secret, "LH2-SIMTEST1", "POST", "/api/v2/lumo/audio",
                                1795582805LL, "nonce_aud_1234567",
                                (const uint8_t *)aud_body, strlen(aud_body), &h_aud));
    const char *tel_body = "{\"rssi_dbm\":-56,\"battery_pct\":95}";
    assert(lumo_hmac_sign_bytes(secret, "LH2-SIMTEST1", "POST", "/api/v2/lumo/telemetry",
                                1795582810LL, "nonce_tel_1234567",
                                (const uint8_t *)tel_body, strlen(tel_body), &h_tel));
    assert(lumo_hmac_sign_bytes(secret, "LH2-SIMTEST1", "GET", "/api/v2/device/voice-messages",
                                1795582815LL, "nonce_vl_12345678", (const uint8_t *)"", 0, &h_vlist));
    assert(lumo_hmac_sign_bytes(secret, "LH2-SIMTEST1", "GET", "/api/v2/device/voice-messages/5/audio",
                                1795582820LL, "nonce_va_12345678", (const uint8_t *)"", 0, &h_vaud));

    lumo_queued_event_t ci = {
        .kind = LUMO_QEV_CHECKIN,
        .event_uuid = "12345678-1234-4234-8234-123456789abc",
        .occurred_at = 1795582800LL,
        .created_uptime_ms = 5000ULL,
        .source = "hub_button",
    };
    lumo_queued_event_t fall = {
        .kind = LUMO_QEV_SAFETY,
        .event_uuid = "22345678-1234-4234-8234-123456789abc",
        .occurred_at = 0LL,
        .created_uptime_ms = 12000ULL,
        .safety_kind = LUMO_SAFETY_CRITICAL_FALL,
        .band_slot = 1,
        .ai_class = 4,
        .ai_conf_pct = 96,
    };
    lumo_queued_event_t sos = {
        .kind = LUMO_QEV_SAFETY,
        .event_uuid = "32345678-1234-4234-8234-123456789abc",
        .occurred_at = 1795582820LL,
        .created_uptime_ms = 15000ULL,
        .safety_kind = LUMO_SAFETY_SOS_BUTTON,
        .band_slot = 0,
        .ai_class = -1,
        .ai_conf_pct = -1,
    };
    lumo_queued_event_t bdisc = {
        .kind = LUMO_QEV_BAND_DISCOVERED,
        .event_uuid = "42345678-1234-4234-8234-123456789abc",
        .occurred_at = 1795582825LL,
        .created_uptime_ms = 16000ULL,
        .band_slot = 2,
        .band_rssi_dbm = -46,
        .band_mac = "AA:BB:CC:DD:EE:02",
        .band_name = "LUMO-TEST-C3",
    };
    char j_ci[256], j_fall[256], j_sos[256], j_bdisc[320];
    assert(lumo_event_queue_format_json(&ci, 15000ULL, j_ci, sizeof(j_ci)));
    assert(lumo_event_queue_format_json(&fall, 15500ULL, j_fall, sizeof(j_fall)));
    assert(lumo_event_queue_format_json(&sos, 15500ULL, j_sos, sizeof(j_sos)));
    assert(lumo_event_queue_format_json(&bdisc, 16500ULL, j_bdisc, sizeof(j_bdisc)));

    /* Verify WAV produced by Python if path passed as argv[2] */
    printf("{\"ws\":{\"serial\":\"%s\",\"ts\":\"%s\",\"nonce\":\"%s\",\"sig\":\"%s\"},"
           "\"audio\":{\"serial\":\"%s\",\"ts\":\"%s\",\"nonce\":\"%s\",\"sig\":\"%s\"},"
           "\"telemetry\":{\"serial\":\"%s\",\"ts\":\"%s\",\"nonce\":\"%s\",\"sig\":\"%s\"},"
           "\"vlist\":{\"serial\":\"%s\",\"ts\":\"%s\",\"nonce\":\"%s\",\"sig\":\"%s\"},"
           "\"vaud\":{\"serial\":\"%s\",\"ts\":\"%s\",\"nonce\":\"%s\",\"sig\":\"%s\"},"
           "\"checkin_json\":%s,\"fall_json\":%s,\"sos_json\":%s,\"band_discovered_json\":%s}\n",
           h_ws.serial, h_ws.timestamp, h_ws.nonce, h_ws.signature,
           h_aud.serial, h_aud.timestamp, h_aud.nonce, h_aud.signature,
           h_tel.serial, h_tel.timestamp, h_tel.nonce, h_tel.signature,
           h_vlist.serial, h_vlist.timestamp, h_vlist.nonce, h_vlist.signature,
           h_vaud.serial, h_vaud.timestamp, h_vaud.nonce, h_vaud.signature,
           j_ci, j_fall, j_sos, j_bdisc);
    return 0;
}

int main(int argc, char **argv)
{
    if (argc >= 2 && strcmp(argv[1], "--emit-vectors") == 0) {
        return emit_vectors();
    }
    if (argc >= 4 && strcmp(argv[1], "--verify-wav") == 0) {
        lumo_wav_header_info_t info;
        bool ok = lumo_wav_verify_file_sha256(argv[2], argv[3], &info);
        printf("WAV_VERIFY=%s sr=%u ch=%u bits=%u bytes=%u\n",
               ok ? "OK" : "FAIL",
               (unsigned)info.sample_rate, (unsigned)info.num_channels,
               (unsigned)info.bits_per_sample, (unsigned)info.data_size);
        return ok ? 0 : 2;
    }
    test_storage_profiles();
    test_gpio42_gestures();
    test_ai_slots_isolation();
    test_queue_config_hw();
    run_phase2_ble_tests();
    run_phase3_prod_tests();
    printf("ALL_HOST_C_TESTS_PASSED\n");
    return 0;
}
