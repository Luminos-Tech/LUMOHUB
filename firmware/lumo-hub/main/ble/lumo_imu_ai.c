/**
 * @file lumo_imu_ai.c
 * @brief Isolated 2-slot TinyML IMU inference & commentary engine (g_ai_slots[2]).
 */
#include "lumo_imu_ai.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

#define LUMO_MPU_ACCEL_LSB_PER_G  4096.0f
#define LUMO_MPU_GYRO_LSB_PER_DPS 131.0f

lumo_ai_ctx_t g_ai_slots[LUMO_AI_MAX_SLOTS];

static const char *s_class_names[LUMO_AI_NUM_CLASSES] = {
    "NORMAL_ADL",
    "WRIST_SHOCK_FALSE_ALERT",
    "DEVICE_DROP_OFF_WRIST",
    "SOFT_FALL_RECOVERING",
    "CRITICAL_FALL_IMMOBILE",
};

const char *lumo_ai_active_model_name(void)
{
#if LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_MLP
    return "LumoEventMLP";
#elif LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_RF25
    return "Compact-RF25";
#elif LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_CNN
    return "LumoBurst1DCNN";
#else
    return "RF-25 + Physics-MLP + 1D-CNN";
#endif
}

const char *lumo_ai_class_name(lumo_ai_class_t cls)
{
    if ((int)cls >= 0 && (int)cls < LUMO_AI_NUM_CLASSES) {
        return s_class_names[(int)cls];
    }
    return "UNKNOWN";
}

void lumo_ai_slots_init(void)
{
    memset(g_ai_slots, 0, sizeof(g_ai_slots));
}

void lumo_ai_slot_reset(uint8_t slot_idx)
{
    if (slot_idx >= LUMO_AI_MAX_SLOTS) {
        return;
    }
    lumo_ai_ctx_t *ctx = &g_ai_slots[slot_idx];
    memset(ctx->ring, 0, sizeof(ctx->ring));
    ctx->head = 0;
    ctx->count = 0;
    ctx->pending_impact_eval = false;
    ctx->pending_impact_ms = 0;
    ctx->last_sample_ms = 0;
}

void lumo_ai_slot_assign(uint8_t slot_idx, const uint8_t mac[6], lumo_wear_mode_t wear_mode)
{
    if (slot_idx >= LUMO_AI_MAX_SLOTS || mac == NULL) {
        return;
    }
    lumo_ai_ctx_t *ctx = &g_ai_slots[slot_idx];
    if (!ctx->has_mac || memcmp(ctx->assigned_mac, mac, 6) != 0) {
        lumo_ai_slot_reset(slot_idx);
        memcpy(ctx->assigned_mac, mac, 6);
        ctx->has_mac = true;
    }
    ctx->wear_mode = wear_mode;
}

void lumo_ai_slot_unassign(uint8_t slot_idx)
{
    if (slot_idx >= LUMO_AI_MAX_SLOTS) {
        return;
    }
    memset(&g_ai_slots[slot_idx], 0, sizeof(g_ai_slots[slot_idx]));
}

void lumo_ai_slot_push_sample(uint8_t slot_idx,
                              float ax_g, float ay_g, float az_g,
                              float gx_dps, float gy_dps, float gz_dps,
                              uint64_t timestamp_ms)
{
    if (slot_idx >= LUMO_AI_MAX_SLOTS) {
        return;
    }
    lumo_ai_ctx_t *ctx = &g_ai_slots[slot_idx];
    ctx->ring[ctx->head][0] = ax_g;
    ctx->ring[ctx->head][1] = ay_g;
    ctx->ring[ctx->head][2] = az_g;
    ctx->ring[ctx->head][3] = gx_dps;
    ctx->ring[ctx->head][4] = gy_dps;
    ctx->ring[ctx->head][5] = gz_dps;
    ctx->head = (uint8_t)((ctx->head + 1U) % LUMO_AI_WINDOW_LEN);
    if (ctx->count < LUMO_AI_WINDOW_LEN) {
        ctx->count++;
    }
    ctx->last_sample_ms = timestamp_ms;
}

void lumo_ai_slot_push_raw_mpu6050(uint8_t slot_idx,
                                   int16_t ax_raw, int16_t ay_raw, int16_t az_raw,
                                   int16_t gx_raw, int16_t gy_raw, int16_t gz_raw,
                                   uint64_t timestamp_ms)
{
    lumo_ai_slot_push_sample(
        slot_idx,
        (float)ax_raw / LUMO_MPU_ACCEL_LSB_PER_G,
        (float)ay_raw / LUMO_MPU_ACCEL_LSB_PER_G,
        (float)az_raw / LUMO_MPU_ACCEL_LSB_PER_G,
        (float)gx_raw / LUMO_MPU_GYRO_LSB_PER_DPS,
        (float)gy_raw / LUMO_MPU_GYRO_LSB_PER_DPS,
        (float)gz_raw / LUMO_MPU_GYRO_LSB_PER_DPS,
        timestamp_ms);
}

bool lumo_ai_slot_buffer_ready(uint8_t slot_idx)
{
    return (slot_idx < LUMO_AI_MAX_SLOTS) && (g_ai_slots[slot_idx].count >= LUMO_AI_WINDOW_LEN);
}

uint8_t lumo_ai_slot_buffer_count(uint8_t slot_idx)
{
    return (slot_idx < LUMO_AI_MAX_SLOTS) ? g_ai_slots[slot_idx].count : 0;
}

static lumo_ai_class_t argmax_5_probs(const float probs[LUMO_AI_NUM_CLASSES], uint8_t *conf_pct)
{
    int best = 0;
    float best_p = probs[0];
    for (int i = 1; i < LUMO_AI_NUM_CLASSES; i++) {
        if (probs[i] > best_p) {
            best_p = probs[i];
            best = i;
        }
    }
    if (conf_pct != NULL) {
        int pct = (int)(best_p * 100.0f + 0.5f);
        if (pct < 0) pct = 0;
        if (pct > 100) pct = 100;
        *conf_pct = (uint8_t)pct;
    }
    return (lumo_ai_class_t)best;
}

static void format_active_tag(const lumo_ai_dual_result_t *res, char *tag, size_t tag_len)
{
#if LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_MLP
    snprintf(tag, tag_len, "MLP:%u%%", res->mlp.confidence_pct);
#elif LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_RF25
    snprintf(tag, tag_len, "RF:%u%%", res->rf.confidence_pct);
#elif LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_CNN
    snprintf(tag, tag_len, "CNN:%u%%", res->cnn.confidence_pct);
#else
    snprintf(tag, tag_len, "RF:%u%% MLP:%u%% CNN:%u%%",
             res->rf.confidence_pct, res->mlp.confidence_pct, res->cnn.confidence_pct);
#endif
}

static void populate_commentary(lumo_ai_dual_result_t *out, lumo_wear_mode_t wear_mode)
{
    char model_tag[48];
    format_active_tag(out, model_tag, sizeof(model_tag));
    const char *wtag = (wear_mode == LUMO_WEAR_CHEST_PENDANT) ? "Day chuyen" : "Vong tay";

    switch (out->final_class) {
    case LUMO_AI_CLASS_NORMAL_ADL:
        snprintf(out->commentary, sizeof(out->commentary),
                 "[AI|%s] Binh thuong: %.2fg goc %.0f deg (%s)",
                 wtag, (double)out->peak_g, (double)out->tilt_deg, model_tag);
        break;
    case LUMO_AI_CLASS_WRIST_SHOCK_FALSE:
        snprintf(out->commentary, sizeof(out->commentary),
                 "[AI|%s] Chan bao gia: Chan dong %.2fg goc %.0f deg (%s)",
                 wtag, (double)out->peak_g, (double)out->tilt_deg, model_tag);
        break;
    case LUMO_AI_CLASS_DEVICE_DROPPED:
        snprintf(out->commentary, sizeof(out->commentary),
                 "[AI|%s] Chan bao gia: Thao/roi thiet bi %.2fg (%s)",
                 wtag, (double)out->peak_g, model_tag);
        break;
    case LUMO_AI_CLASS_SOFT_FALL_RECOVER:
        snprintf(out->commentary, sizeof(out->commentary),
                 "[AI|%s] Canh bao vang: Truot nga %.2fg (nghieng %.0f deg) -> Hoi tham (%s)",
                 wtag, (double)out->peak_g, (double)out->tilt_deg, model_tag);
        break;
    case LUMO_AI_CLASS_CRITICAL_FALL:
        snprintf(out->commentary, sizeof(out->commentary),
                 "[AI|%s] KHAN CAP (%u%%): Te nga nang %.2fg, do %.0f deg & bat dong (%s)",
                 wtag, out->final_confidence_pct, (double)out->peak_g, (double)out->tilt_deg, model_tag);
        break;
    default:
        snprintf(out->commentary, sizeof(out->commentary), "[AI|%s] Unknown class", wtag);
        break;
    }
}

void lumo_ai_format_metrics(const lumo_ai_dual_result_t *res, char *buf, size_t buf_len)
{
    if (res == NULL || buf == NULL || buf_len == 0) return;
#if LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_MLP
    snprintf(buf, buf_len, "MLP=%s(%u%%,%luus) | FINAL=%s(%u%%)",
             lumo_ai_class_name(res->mlp.pred_class), res->mlp.confidence_pct, (unsigned long)res->mlp.latency_us,
             lumo_ai_class_name(res->final_class), res->final_confidence_pct);
#else
    snprintf(buf, buf_len, "FINAL=%s(%u%%)",
             lumo_ai_class_name(res->final_class), res->final_confidence_pct);
#endif
}

void lumo_ai_evaluate_window(const float window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                             lumo_ai_dual_result_t *out)
{
    memset(out, 0, sizeof(*out));
    lumo_ai_extract_features(window, out->features);
    lumo_ai_predict_cnn(window, &out->cnn);
    lumo_ai_predict_feature_mlp(out->features, &out->mlp);
    lumo_ai_predict_feature_rf(out->features, &out->rf);

#if LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_MLP
    memcpy(out->ensemble_probs, out->mlp.probs, sizeof(out->ensemble_probs));
    out->models_agree = true;
#elif LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_RF25
    memcpy(out->ensemble_probs, out->rf.probs, sizeof(out->ensemble_probs));
    out->models_agree = true;
#elif LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_CNN
    memcpy(out->ensemble_probs, out->cnn.probs, sizeof(out->ensemble_probs));
    out->models_agree = true;
#else
    for (int c = 0; c < LUMO_AI_NUM_CLASSES; c++) {
        out->ensemble_probs[c] =
            0.20f * out->cnn.probs[c] + 0.40f * out->mlp.probs[c] + 0.40f * out->rf.probs[c];
    }
    out->models_agree = (out->cnn.pred_class == out->mlp.pred_class) &&
                        (out->mlp.pred_class == out->rf.pred_class);
#endif
    out->final_class = argmax_5_probs(out->ensemble_probs, &out->final_confidence_pct);
    out->peak_g = out->features[1];
    out->tilt_deg = out->features[6] * 180.0f;
    out->pulse_width_ratio = out->features[3];
    out->should_suppress_alarm =
        (out->final_class == LUMO_AI_CLASS_NORMAL_ADL ||
         out->final_class == LUMO_AI_CLASS_WRIST_SHOCK_FALSE ||
         out->final_class == LUMO_AI_CLASS_DEVICE_DROPPED);
    out->should_trigger_voice_check =
        (out->final_class == LUMO_AI_CLASS_SOFT_FALL_RECOVER ||
         out->final_class == LUMO_AI_CLASS_CRITICAL_FALL);
    populate_commentary(out, LUMO_WEAR_WRIST_BAND);
}

void lumo_ai_evaluate_window_for_mode(const float window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                                      lumo_wear_mode_t wear_mode,
                                      lumo_ai_dual_result_t *out)
{
    if (out == NULL) return;
    lumo_ai_evaluate_window(window, out);
    /* wear_mode post-processing (Spec §0.3 / §5.3): chest pendant shock + sustained tilt => soft fall check */
    if (wear_mode == LUMO_WEAR_CHEST_PENDANT &&
        out->final_class == LUMO_AI_CLASS_WRIST_SHOCK_FALSE &&
        out->tilt_deg >= 55.0f && out->features[15] >= 0.70f) {
        out->final_class = LUMO_AI_CLASS_SOFT_FALL_RECOVER;
        out->should_suppress_alarm = false;
        out->should_trigger_voice_check = true;
    }
    populate_commentary(out, wear_mode);
}

bool lumo_ai_slot_snapshot_window(uint8_t slot_idx,
                                  float out_window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                                  lumo_wear_mode_t *out_wear_mode)
{
    if (slot_idx >= LUMO_AI_MAX_SLOTS || out_window == NULL) return false;
    const lumo_ai_ctx_t *ctx = &g_ai_slots[slot_idx];
    if (ctx->count < LUMO_AI_WINDOW_LEN) return false;
    for (int t = 0; t < LUMO_AI_WINDOW_LEN; t++) {
        int idx = (int)((ctx->head + (uint8_t)t) % LUMO_AI_WINDOW_LEN);
        for (int c = 0; c < LUMO_AI_CHANNELS; c++) out_window[t][c] = ctx->ring[idx][c];
    }
    if (out_wear_mode != NULL) *out_wear_mode = ctx->wear_mode;
    return true;
}

bool lumo_ai_slot_evaluate_ring(uint8_t slot_idx, lumo_ai_dual_result_t *out)
{
    float chronological[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS];
    lumo_wear_mode_t wear_mode = LUMO_WEAR_WRIST_BAND;
    if (out == NULL || !lumo_ai_slot_snapshot_window(slot_idx, chronological, &wear_mode)) return false;
    lumo_ai_evaluate_window_for_mode(chronological, wear_mode, out);
    return true;
}

bool lumo_ai_slot_ring_has_recent_peak(uint8_t slot_idx, float threshold_g)
{
    if (slot_idx >= LUMO_AI_MAX_SLOTS) return false;
    const lumo_ai_ctx_t *ctx = &g_ai_slots[slot_idx];
    if (ctx->count < LUMO_AI_WINDOW_LEN) return false;
    for (int t = 8; t <= 15; t++) {
        int idx = (int)((ctx->head + (uint8_t)t) % LUMO_AI_WINDOW_LEN);
        float ax = ctx->ring[idx][0], ay = ctx->ring[idx][1], az = ctx->ring[idx][2];
        if (sqrtf(ax * ax + ay * ay + az * az) >= threshold_g) return true;
    }
    return false;
}

static void fill_baseline(float win[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS], float noise_a, float noise_g)
{
    for (int t = 0; t < LUMO_AI_WINDOW_LEN; t++) {
        float jitter = (float)((t % 3) - 1) * noise_a;
        float gj = ((t % 2 == 0) ? 1.0f : -1.0f) * noise_g;
        win[t][0] = jitter * 0.5f; win[t][1] = jitter * 0.5f; win[t][2] = 1.0f + jitter;
        win[t][3] = 1.2f + gj; win[t][4] = -0.8f + gj * 0.6f; win[t][5] = 0.4f - gj * 0.5f;
    }
}

void lumo_ai_run_self_test(void)
{
    float win[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS];
    lumo_ai_dual_result_t res;
    fill_baseline(win, 0.03f, 4.0f);
    for (int t = 8; t <= 10; t++) { win[t][0] = 0.18f; win[t][2] = 0.28f; win[t][3] = 140.0f; win[t][4] = 95.0f; }
    win[11][0] = 4.5f; win[11][1] = 1.8f; win[11][2] = 2.7f; win[11][3] = 175.0f;
    win[12][0] = 2.9f; win[12][1] = 1.2f; win[12][2] = 1.6f; win[12][3] = 105.0f;
    for (int t = 14; t < 30; t++) {
        win[t][0] = 0.99f + 0.015f * sinf((float)t * 0.4f);
        win[t][1] = 0.08f;
        win[t][2] = 0.09f;
        win[t][3] = 1.2f + ((t % 2 == 0) ? 2.1f : -1.9f);
        win[t][4] = -0.8f + ((t % 3 == 0) ? 1.7f : -1.5f);
        win[t][5] = 0.4f + ((t % 2 == 0) ? 0.9f : -0.8f);
    }
    lumo_ai_evaluate_window(win, &res);
    printf("[AI_SELF_TEST] model=%s hard_fall=%s(%u%%)\n",
           lumo_ai_active_model_name(), lumo_ai_class_name(res.final_class), (unsigned)res.final_confidence_pct);
}

void lumo_ai_init(void) { lumo_ai_slots_init(); }
void lumo_ai_reset_buffer(void) { lumo_ai_slot_reset(0); }
void lumo_ai_push_sample(float ax, float ay, float az, float gx, float gy, float gz, uint64_t ts) { lumo_ai_slot_push_sample(0, ax, ay, az, gx, gy, gz, ts); }
void lumo_ai_push_raw_mpu6050(int16_t ax, int16_t ay, int16_t az, int16_t gx, int16_t gy, int16_t gz, uint64_t ts) { lumo_ai_slot_push_raw_mpu6050(0, ax, ay, az, gx, gy, gz, ts); }
bool lumo_ai_buffer_ready(void) { return lumo_ai_slot_buffer_ready(0); }
uint8_t lumo_ai_buffer_count(void) { return lumo_ai_slot_buffer_count(0); }
bool lumo_ai_evaluate_ring(lumo_ai_dual_result_t *out) { return lumo_ai_slot_evaluate_ring(0, out); }
bool lumo_ai_ring_has_recent_peak(float threshold_g) { return lumo_ai_slot_ring_has_recent_peak(0, threshold_g); }
