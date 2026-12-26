#include "lumo_hub_fsm.h"
#include <stdatomic.h>
#include <stdio.h>
#include <string.h>
#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "audio/audio_player.h"
#include "ble/lumo_band_central.h"
#include "ble/lumo_band_state.h"
#include "button/button.h"
#include "button/lumo_gesture.h"
#include "fsm/lumo_audio_worker.h"
#include "hw/lumo_hw.h"
#include "net/lumo_event_queue.h"
#include "net/lumo_hmac.h"
#include "net/lumo_time.h"
#include "record/record.h"
#include "storage/lumo_storage.h"
static const char *TAG = "HUB_FSM";
#define BUTTON_GPIO        GPIO_NUM_42
#define BUTTON_DEBOUNCE_MS 30U
static lumo_hub_config_t *s_cfg = NULL;
static button_t s_btn;
static lumo_gesture_fsm_t s_gesture;
static _Atomic(lumo_hub_mode_t) s_mode = LUMO_MODE_IDLE;
static atomic_bool s_clear_alarm;
static atomic_bool s_provisioning_active;
static bool s_alarm_local_muted = false;
static bool s_voice_hw_muted_block = false;
static uint64_t s_mode_started_ms = 0;
static uint64_t s_last_siren_ms = 0;
static bool s_voice_rec_active = false;
static uint8_t s_pending_band_slot = 0;
static bool s_pending_is_critical = false;
static uint8_t s_pending_ai_class = 0;
static uint8_t s_pending_ai_conf = 0;
static uint64_t now_ms(void) { return (uint64_t)(esp_timer_get_time() / 1000ULL); }

static void push_queued_event(lumo_qev_type_t kind, lumo_queued_event_t *ev)
{
    ev->kind = kind;
    lumo_hmac_generate_uuid_v4(ev->event_uuid);
    ev->occurred_at = lumo_time_now_unix();
    ev->created_uptime_ms = now_ms();
    (void)lumo_event_queue_push(ev);
    lumo_ws_v2_kick_queue_drain();
}

static void enqueue_checkin(const char *source)
{
    lumo_queued_event_t ev = {0};
    snprintf(ev.source, sizeof(ev.source), "%s", source ? source : "hub_button");
    push_queued_event(LUMO_QEV_CHECKIN, &ev);
}

static void enqueue_safety(lumo_safety_kind_t kind, uint8_t band_slot, int8_t ai_cls, int16_t ai_conf)
{
    lumo_queued_event_t ev = {0};
    ev.safety_kind = kind;
    ev.band_slot = band_slot;
    ev.ai_class = ai_cls;
    ev.ai_conf_pct = ai_conf;
    push_queued_event(LUMO_QEV_SAFETY, &ev);
}

static void enqueue_band_discovered(const lumo_band_discovered_t *found)
{
    if (found == NULL) return;
    lumo_queued_event_t ev = {0};
    ev.band_slot = found->suggested_slot;
    ev.ai_class = -1;
    ev.ai_conf_pct = -1;
    ev.band_rssi_dbm = found->rssi_dbm;
    snprintf(ev.band_mac, sizeof(ev.band_mac), "%s", found->mac_str);
    snprintf(ev.band_name, sizeof(ev.band_name), "%s", found->device_name);
    push_queued_event(LUMO_QEV_BAND_DISCOVERED, &ev);
}

static void enqueue_play_file(const char *path, uint8_t vol, bool interrupt_current)
{
    lumo_audio_job_t j = {.kind = AUDIO_JOB_PLAY_FILE, .volume = vol};
    snprintf(j.arg, sizeof(j.arg), "%s", path);
    lumo_audio_worker_enqueue(&j, interrupt_current);
}

static void enter_red_alarm(lumo_safety_kind_t kind, uint8_t slot, int8_t cls, int16_t conf)
{
    s_mode = LUMO_MODE_ALARM_RED;
    s_gesture.consumed = s_gesture.was_pressed;
    s_alarm_local_muted = false;
    s_mode_started_ms = now_ms();
    s_last_siren_ms = 0;
    lumo_hw_set_led(LUMO_LED_ALARM_RED, 100);
    enqueue_safety(kind, slot, cls, conf);
    enqueue_play_file(LUMO_SYS_WAV_RISK, 100, true);
}

static void handle_gesture(lumo_gesture_event_t ev, const lumo_hub_config_t *settings)
{
    switch (ev) {
    case LUMO_GESTURE_CANCEL_GRACE:
        ESP_LOGI(TAG, "Grace period cancelled via GPIO42 -> check-in");
        s_mode = LUMO_MODE_IDLE;
        band_slots_clear_all_pending_falls();
        lumo_hw_set_led(LUMO_LED_CHECKIN_GREEN, settings->led_brightness);
        enqueue_checkin("hub_button");
        if (lumo_audio_worker_has_pending_ota()) lumo_audio_worker_trigger_sync();
        enqueue_play_file(LUMO_SYS_WAV_BEEP, settings->speaker_volume, true);
        break;

    case LUMO_GESTURE_MUTE_ALARM_LOCAL:
        ESP_LOGW(TAG, "Red alarm muted locally (>=2s hold); incident stays OPEN");
        s_alarm_local_muted = true;
        lumo_audio_worker_stop_all();
        lumo_hw_set_led(LUMO_LED_ALARM_RED_SLOW, settings->led_brightness);
        {
            lumo_queued_event_t ack = {0};
            push_queued_event(LUMO_QEV_LOCAL_ACK, &ack);
        }
        break;

    case LUMO_GESTURE_SHORT_CHECKIN:
        ESP_LOGI(TAG, "Short press -> Household check-in");
        lumo_hw_set_led(LUMO_LED_CHECKIN_GREEN, settings->led_brightness);
        enqueue_checkin("hub_button");
        {
            lumo_audio_job_t j = {.kind = AUDIO_JOB_CHECKIN_GREET, .volume = settings->speaker_volume};
            lumo_audio_worker_enqueue(&j, false);
        }
        break;

    case LUMO_GESTURE_VOICE_START:
        if (lumo_hw_is_mic_muted()) {
            ESP_LOGW(TAG, "Hardware mic mute active (GPIO38) -> ignoring AI recording");
            s_voice_hw_muted_block = true;
            lumo_hw_set_led(LUMO_LED_MIC_MUTED, settings->led_brightness);
            enqueue_play_file(LUMO_SYS_WAV_OFF, settings->speaker_volume, true);
        } else {
            s_voice_hw_muted_block = false;
            (void)audio_stop();
            const recorder_config_t rcfg = {.output_path = LUMO_TMP_RECORD_WAV_PATH, .sample_rate = 16000, .duration_ms = 4500};
            s_voice_rec_active = (recorder_start(&rcfg) == ESP_OK);
            lumo_hw_set_led(s_voice_rec_active ? LUMO_LED_LISTENING_BLUE : LUMO_LED_IDLE, settings->led_brightness);
            if (!s_voice_rec_active) { ESP_LOGE(TAG, "recorder_start failed"); }
        }
        break;

    case LUMO_GESTURE_VOICE_STOP_AND_SEND:
        if (s_voice_hw_muted_block) { s_voice_hw_muted_block = false; break; }
        if (!s_voice_rec_active) break;
        s_voice_rec_active = false;
        if (recorder_stop() != ESP_OK || recorder_get_last_error() != ESP_OK || lumo_hw_is_mic_muted()) {
            (void)remove(LUMO_TMP_RECORD_WAV_PATH);
            lumo_hw_set_led(lumo_hw_is_mic_muted() ? LUMO_LED_MIC_MUTED : LUMO_LED_IDLE, settings->led_brightness);
            break;
        }
        lumo_hw_set_led(LUMO_LED_THINKING_CYAN, settings->led_brightness);
        {
            lumo_audio_job_t j = {.kind = AUDIO_JOB_UPLOAD_AI, .volume = settings->speaker_volume};
            snprintf(j.arg, sizeof(j.arg), "%s", LUMO_TMP_RECORD_WAV_PATH);
            lumo_audio_worker_enqueue(&j, false);
        }
        break;

    case LUMO_GESTURE_VOICE_ABORT:
        s_voice_hw_muted_block = false;
        s_voice_rec_active = false;
        (void)recorder_stop();
        (void)remove(LUMO_TMP_RECORD_WAV_PATH);
        lumo_hw_set_led(LUMO_LED_IDLE, settings->led_brightness);
        break;

    case LUMO_GESTURE_SOS_TRIGGER:
        ESP_LOGE(TAG, "GPIO42 held >= 5.0s -> IMMEDIATE SOS!");
        s_voice_hw_muted_block = false;
        s_voice_rec_active = false;
        if (recorder_is_recording()) (void)recorder_stop();
        (void)remove(LUMO_TMP_RECORD_WAV_PATH);
        enter_red_alarm(LUMO_SAFETY_SOS_BUTTON, 0, -1, -1);
        break;

    case LUMO_GESTURE_TRIPLE_CLICK_PAIR:
        ESP_LOGI(TAG, "Triple click -> Band Pair Mode (60s)");
        if (lumo_band_central_start_pair_mode(60000)) {
            s_mode = LUMO_MODE_BAND_PAIR;
            s_mode_started_ms = now_ms();
            lumo_hw_set_led(LUMO_LED_PAIR_PURPLE, settings->led_brightness);
        }
        break;

    default:
        break;
    }
}

static void hub_fsm_task(void *arg)
{
    (void)arg;
    lumo_hub_config_t settings;
    lumo_config_snapshot(s_cfg, &settings);
    lumo_hw_set_led(LUMO_LED_IDLE, settings.led_brightness);

    for (;;) {
        lumo_config_snapshot(s_cfg, &settings);
        uint32_t t32 = (uint32_t)now_ms();
        button_update(&s_btn, t32);
        if (atomic_load(&s_provisioning_active)) {
            s_gesture.was_pressed = button_is_pressed(&s_btn);
            s_gesture.consumed = s_gesture.was_pressed;
            vTaskDelay(pdMS_TO_TICKS(20));
            continue;
        }
        if (atomic_exchange(&s_clear_alarm, false) && s_mode == LUMO_MODE_ALARM_RED) {
            s_mode = LUMO_MODE_IDLE;
            s_alarm_local_muted = false;
            band_slots_clear_all_pending_falls();
            lumo_audio_worker_stop_all();
            lumo_hw_set_led(LUMO_LED_CHECKIN_GREEN, settings.led_brightness);
            if (lumo_audio_worker_has_pending_ota()) lumo_audio_worker_trigger_sync();
        }

        bool allow_pair = (s_mode == LUMO_MODE_IDLE) && (lumo_band_central_paired_count() < 2U);
        lumo_gesture_event_t ev = lumo_gesture_step(
            &s_gesture, button_is_pressed(&s_btn), t32, s_mode, allow_pair);
        if (ev != LUMO_GESTURE_NONE) handle_gesture(ev, &settings);

        uint64_t t64 = now_ms();
        if (s_mode == LUMO_MODE_IDLE) {
            for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
                bool is_crit = false; uint8_t cls = 0, conf = 0;
                if (band_slot_consume_pending_fall(i, &is_crit, &cls, &conf)) {
                    s_mode = LUMO_MODE_GRACE_PERIOD;
                    s_gesture.consumed = s_gesture.was_pressed;
                    s_mode_started_ms = t64;
                    s_pending_band_slot = (uint8_t)(i + 1U);
                    s_pending_is_critical = is_crit;
                    s_pending_ai_class = cls;
                    s_pending_ai_conf = conf;
                    lumo_hw_set_led(LUMO_LED_GRACE_AMBER, settings.led_brightness);
                    enqueue_play_file(LUMO_SYS_WAV_CHECK_LIFE, settings.speaker_volume, true);
                    ESP_LOGW(TAG, "Slot %u fall -> Grace Period (%us)",
                             (unsigned)s_pending_band_slot, (unsigned)settings.grace_period_sec);
                    break;
                }
            }
        } else if (s_mode == LUMO_MODE_GRACE_PERIOD) {
            if (t64 - s_mode_started_ms >= (uint64_t)settings.grace_period_sec * 1000ULL) {
                enter_red_alarm(
                    s_pending_is_critical ? LUMO_SAFETY_CRITICAL_FALL : LUMO_SAFETY_SOFT_FALL,
                    s_pending_band_slot, (int8_t)s_pending_ai_class, (int16_t)s_pending_ai_conf);
            }
        } else if (s_mode == LUMO_MODE_ALARM_RED) {
            if (!s_alarm_local_muted && !audio_is_playing() && (t64 - s_last_siren_ms) >= 6000ULL) {
                s_last_siren_ms = t64;
                enqueue_play_file(LUMO_SYS_WAV_RISK, 100, false);
            }
        } else if (s_mode == LUMO_MODE_BAND_PAIR) {
            lumo_band_discovered_t found;
            if (lumo_band_central_consume_discovered(&found)) {
                ESP_LOGI(TAG, "Near-field Band discovered: %s (slot=%u rssi=%d)",
                         found.mac_str, (unsigned)found.suggested_slot, (int)found.rssi_dbm);
                enqueue_band_discovered(&found);
                s_mode = LUMO_MODE_IDLE;
                lumo_hw_set_led(LUMO_LED_CHECKIN_GREEN, settings.led_brightness);
                enqueue_play_file(LUMO_SYS_WAV_BEEP, settings.speaker_volume, true);
            } else if (!lumo_band_central_is_pairing() || (t64 - s_mode_started_ms) >= 60000ULL) {
                lumo_band_central_stop_pair_mode();
                s_mode = LUMO_MODE_IDLE;
                lumo_hw_set_led(LUMO_LED_IDLE, settings.led_brightness);
            }
            if (s_mode == LUMO_MODE_IDLE && lumo_audio_worker_has_pending_ota()) lumo_audio_worker_trigger_sync();
        }
        vTaskDelay(pdMS_TO_TICKS(10));
    }
}

static void cb_sync_config(const lumo_hub_config_t *new_cfg, void *ctx)
{
    (void)ctx;
    audio_set_default_volume(new_cfg->speaker_volume);
    if (s_mode == LUMO_MODE_IDLE) lumo_hw_set_led(LUMO_LED_IDLE, new_cfg->led_brightness);
}

static void cb_play_voice_slot(const char *slot_key, uint8_t vol, void *ctx)
{
    (void)ctx;
    if (s_mode == LUMO_MODE_ALARM_RED) return;
    lumo_audio_job_t j = {.kind = AUDIO_JOB_PLAY_SLOT, .volume = vol};
    snprintf(j.arg, sizeof(j.arg), "%s", slot_key);
    lumo_audio_worker_enqueue(&j, false);
}

static void cb_speak(const char *job_id, const char *audio_path, uint8_t vol, const char *sha, void *ctx)
{
    (void)job_id; (void)ctx;
    if (s_mode == LUMO_MODE_ALARM_RED || !audio_path) return;
    lumo_audio_job_t j = {.kind = AUDIO_JOB_SPEAK_URL, .volume = vol};
    int n = snprintf(j.arg, sizeof(j.arg), "%s", audio_path);
    if (n < 0 || (size_t)n >= sizeof(j.arg)) return;
    if (sha) {
        n = snprintf(j.sha256, sizeof(j.sha256), "%s", sha);
        if (n < 0 || (size_t)n >= sizeof(j.sha256)) return;
    }
    lumo_audio_worker_enqueue(&j, false);
}

static void cb_clear_alarm(void *ctx) { (void)ctx; atomic_store(&s_clear_alarm, true); }
static void cb_sync_voices(void *ctx) { (void)ctx; lumo_audio_worker_trigger_sync(); }
static void cb_self_test(void *ctx)
{
    (void)ctx;
    lumo_hub_config_t settings;
    lumo_config_snapshot(s_cfg, &settings);
    lumo_audio_job_t j = {.kind = AUDIO_JOB_SELF_TEST, .volume = settings.speaker_volume};
    lumo_audio_worker_enqueue(&j, false);
}
void lumo_hub_fsm_set_provisioning_active(bool active) { atomic_store(&s_provisioning_active, active); }

esp_err_t lumo_hub_fsm_start(lumo_hub_config_t *cfg, lumo_ws_v2_callbacks_t *out_ws_cbs)
{
    if (!cfg || !out_ws_cbs) return ESP_ERR_INVALID_ARG;
    s_cfg = cfg;
    audio_set_default_volume(cfg->speaker_volume);
    esp_err_t err = button_init(&s_btn, BUTTON_GPIO, 0, BUTTON_DEBOUNCE_MS);
    if (err != ESP_OK) return err;
    lumo_gesture_init(&s_gesture);
    err = lumo_audio_worker_start(cfg, &s_mode);
    if (err != ESP_OK) return err;

    memset(out_ws_cbs, 0, sizeof(*out_ws_cbs));
    out_ws_cbs->on_sync_config = cb_sync_config; out_ws_cbs->on_play_voice_slot = cb_play_voice_slot;
    out_ws_cbs->on_speak = cb_speak; out_ws_cbs->on_clear_alarm = cb_clear_alarm;
    out_ws_cbs->on_sync_voices = cb_sync_voices; out_ws_cbs->on_self_test = cb_self_test;
    out_ws_cbs->on_ota_update = lumo_audio_worker_on_ota_update;
    if (xTaskCreatePinnedToCore(hub_fsm_task, "hub_fsm_task", 6144, NULL, 10, NULL, 1) != pdPASS) return ESP_ERR_NO_MEM;
    return ESP_OK;
}
