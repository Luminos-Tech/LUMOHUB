/**
 * @file lumo_imu_ai_models.c
 * @brief Physics feature extraction & TinyML inference kernels (reentrant, no shared static state).
 */
#include "lumo_imu_ai.h"
#if LUMO_AI_USE_CNN
#include "lumo_hub_cnn_model.h"
#endif
#if LUMO_AI_USE_MLP
#include "lumo_hub_feature_model.h"
#endif
#if LUMO_AI_USE_RF
#include "lumo_hub_rf_model.h"
#endif

#include <math.h>
#include <stdlib.h>
#include <string.h>

#ifdef ESP_PLATFORM
#include "esp_timer.h"
static uint64_t model_now_us(void) { return (uint64_t)esp_timer_get_time(); }
#else
static uint64_t model_now_us(void) { return 0ULL; }
#endif

#define LUMO_RAD_TO_DEG 57.2957795f

#if LUMO_AI_USE_CNN || LUMO_AI_USE_MLP
static void softmax_5(const float logits[LUMO_AI_NUM_CLASSES], float probs[LUMO_AI_NUM_CLASSES])
{
    float max_v = logits[0];
    for (int i = 1; i < LUMO_AI_NUM_CLASSES; i++) {
        if (logits[i] > max_v) max_v = logits[i];
    }
    float sum_e = 0.0f;
    for (int i = 0; i < LUMO_AI_NUM_CLASSES; i++) {
        float e = expf(logits[i] - max_v);
        probs[i] = e;
        sum_e += e;
    }
    if (sum_e > 0.0f) {
        for (int i = 0; i < LUMO_AI_NUM_CLASSES; i++) probs[i] /= sum_e;
    }
}
#endif

static lumo_ai_class_t argmax_5(const float probs[LUMO_AI_NUM_CLASSES], uint8_t *conf_pct)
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

void lumo_ai_extract_features(const float window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                              float out_features[LUMO_AI_NUM_FEATURES])
{
    float mag_a[LUMO_AI_WINDOW_LEN];
    float mag_g[LUMO_AI_WINDOW_LEN];
    float gyro_norm[LUMO_AI_WINDOW_LEN];

    for (int t = 0; t < LUMO_AI_WINDOW_LEN; t++) {
        float ax = window[t][0], ay = window[t][1], az = window[t][2];
        float gx = window[t][3], gy = window[t][4], gz = window[t][5];
        mag_a[t] = sqrtf(ax * ax + ay * ay + az * az);
        mag_g[t] = sqrtf(gx * gx + gy * gy + gz * gz);
        gyro_norm[t] = mag_g[t] / 250.0f;
    }

    float pre_min = mag_a[0];
    for (int t = 1; t < 12; t++) if (mag_a[t] < pre_min) pre_min = mag_a[t];
    out_features[0] = pre_min;

    float peak_g = mag_a[0];
    for (int t = 1; t < LUMO_AI_WINDOW_LEN; t++) if (mag_a[t] > peak_g) peak_g = mag_a[t];
    out_features[1] = peak_g;

    float sum_imp_a = 0.0f;
    for (int t = 9; t <= 14; t++) sum_imp_a += mag_a[t];
    out_features[2] = sum_imp_a / 6.0f;

    int width_cnt = 0;
    float peak_gyro = gyro_norm[8];
    for (int t = 8; t <= 16; t++) {
        if (mag_a[t] >= 2.2f) width_cnt++;
        if (gyro_norm[t] > peak_gyro) peak_gyro = gyro_norm[t];
    }
    out_features[3] = (float)width_cnt / 9.0f;
    out_features[4] = peak_gyro;

    float sum_g_sq = 0.0f;
    for (int t = 9; t <= 14; t++) sum_g_sq += gyro_norm[t] * gyro_norm[t];
    out_features[5] = sqrtf(sum_g_sq / 6.0f);

    float a_pre[3] = {0.0f}, a_post[3] = {0.0f};
    for (int t = 0; t < 8; t++) {
        for (int c = 0; c < 3; c++) a_pre[c] += window[t][c];
    }
    for (int c = 0; c < 3; c++) a_pre[c] /= 8.0f;
    for (int t = 18; t < 30; t++) {
        for (int c = 0; c < 3; c++) a_post[c] += window[t][c];
    }
    for (int c = 0; c < 3; c++) a_post[c] /= 12.0f;

    float n_pre = sqrtf(a_pre[0] * a_pre[0] + a_pre[1] * a_pre[1] + a_pre[2] * a_pre[2]);
    float n_post = sqrtf(a_post[0] * a_post[0] + a_post[1] * a_post[1] + a_post[2] * a_post[2]);
    float dot = a_pre[0] * a_post[0] + a_pre[1] * a_post[1] + a_pre[2] * a_post[2];
    float cos_t = dot / (n_pre * n_post + 1e-6f);
    if (cos_t < -1.0f) cos_t = -1.0f;
    if (cos_t > 1.0f) cos_t = 1.0f;
    out_features[6] = (acosf(cos_t) * LUMO_RAD_TO_DEG) / 180.0f;

    int primary_axis = 0;
    float max_abs_pre = fabsf(a_pre[0]);
    for (int c = 1; c < 3; c++) {
        float v = fabsf(a_pre[c]);
        if (v > max_abs_pre) { max_abs_pre = v; primary_axis = c; }
    }
    out_features[7] = max_abs_pre - fabsf(a_post[primary_axis]);

    float sum_pa = 0.0f, sum_pg = 0.0f;
    for (int t = 16; t < 30; t++) { sum_pa += mag_a[t]; sum_pg += gyro_norm[t]; }
    float mean_pa = sum_pa / 14.0f, mean_pg = sum_pg / 14.0f;
    float var_pa = 0.0f, var_pg = 0.0f;
    for (int t = 16; t < 30; t++) {
        float da = mag_a[t] - mean_pa, dg = gyro_norm[t] - mean_pg;
        var_pa += da * da; var_pg += dg * dg;
    }
    out_features[8] = mean_pa;
    out_features[9] = sqrtf(var_pa / 14.0f);
    out_features[10] = mean_pg;
    out_features[11] = sqrtf(var_pg / 14.0f);

    float sum_mg = 0.0f;
    for (int t = 18; t < 30; t++) sum_mg += mag_g[t];
    float mean_mg = sum_mg / 12.0f, var_mg = 0.0f;
    for (int t = 18; t < 30; t++) { float d = mag_g[t] - mean_mg; var_mg += d * d; }
    out_features[12] = log10f(sqrtf(var_mg / 12.0f) + 1e-4f) / 4.0f + 1.0f;

    float max_jerk = 0.0f;
    for (int t = 8; t <= 15; t++) {
        float j = fabsf(mag_a[t] - mag_a[t - 1]);
        if (j > max_jerk) max_jerk = j;
    }
    out_features[13] = max_jerk;

    float post_e = 0.0f, imp_e = 0.0f;
    for (int t = 16; t < 30; t++) post_e += fabsf(mag_a[t] - 1.0f) + mag_g[t] / 100.0f;
    for (int t = 9; t <= 14; t++) imp_e += fabsf(mag_a[t] - 1.0f) + mag_g[t] / 100.0f;
    out_features[14] = post_e / (imp_e + 0.1f);

    int still_cnt = 0;
    for (int t = 16; t < 30; t++) {
        if (mag_a[t] >= 0.85f && mag_a[t] <= 1.15f && mag_g[t] < 12.0f) still_cnt++;
    }
    out_features[15] = (float)still_cnt / 14.0f;
}

void lumo_ai_predict_cnn(const float window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                         lumo_ai_pred_t *out)
{
#if LUMO_AI_USE_CNN
    uint64_t t0 = model_now_us();
    float x_norm[6][30];
    float (*h1_pool)[15] = (float (*)[15])calloc(24, sizeof(float[15]));
    if (h1_pool == NULL) {
        memset(out, 0, sizeof(*out));
        return;
    }
    for (int t = 0; t < 30; t++) {
        for (int c = 0; c < 3; c++) x_norm[c][t] = window[t][c] / 8.0f;
        for (int c = 3; c < 6; c++) x_norm[c][t] = window[t][c] / 250.0f;
    }
    for (int oc = 0; oc < 24; oc++) {
        float conv_row[30];
        for (int t = 0; t < 30; t++) {
            float acc = LUMO_CNN_CONV1_B[oc];
            for (int ic = 0; ic < 6; ic++) {
                for (int k = 0; k < 5; k++) {
                    int ti = t + k - 2;
                    if (ti >= 0 && ti < 30) acc += x_norm[ic][ti] * LUMO_CNN_CONV1_W[oc][ic][k];
                }
            }
            conv_row[t] = acc > 0.0f ? acc : 0.0f;
        }
        for (int p = 0; p < 15; p++) {
            float a = conv_row[p * 2], b = conv_row[p * 2 + 1];
            h1_pool[oc][p] = (a > b) ? a : b;
        }
    }
    float feat[64];
    for (int oc = 0; oc < 32; oc++) {
        float conv_row[15];
        for (int t = 0; t < 15; t++) {
            float acc = LUMO_CNN_CONV2_B[oc];
            for (int ic = 0; ic < 24; ic++) {
                for (int k = 0; k < 3; k++) {
                    int ti = t + k - 1;
                    if (ti >= 0 && ti < 15) acc += h1_pool[ic][ti] * LUMO_CNN_CONV2_W[oc][ic][k];
                }
            }
            conv_row[t] = acc > 0.0f ? acc : 0.0f;
        }
        float sum_p = 0.0f, max_p = -1e9f;
        for (int p = 0; p < 5; p++) {
            float m = conv_row[p * 3];
            if (conv_row[p * 3 + 1] > m) m = conv_row[p * 3 + 1];
            if (conv_row[p * 3 + 2] > m) m = conv_row[p * 3 + 2];
            sum_p += m;
            if (m > max_p) max_p = m;
        }
        feat[oc] = sum_p / 5.0f;
        feat[32 + oc] = max_p;
    }
    free(h1_pool);

    float fc1[32], logits[LUMO_AI_NUM_CLASSES];
    for (int o = 0; o < 32; o++) {
        float acc = LUMO_CNN_FC1_B[o];
        for (int i = 0; i < 64; i++) acc += feat[i] * LUMO_CNN_FC1_W[o][i];
        fc1[o] = acc > 0.0f ? acc : 0.0f;
    }
    for (int o = 0; o < LUMO_AI_NUM_CLASSES; o++) {
        float acc = LUMO_CNN_FC2_B[o];
        for (int i = 0; i < 32; i++) acc += fc1[i] * LUMO_CNN_FC2_W[o][i];
        logits[o] = acc;
    }
    uint64_t t1 = model_now_us();
    softmax_5(logits, out->probs);
    out->pred_class = argmax_5(out->probs, &out->confidence_pct);
    out->latency_us = (uint32_t)(t1 >= t0 ? (t1 - t0) : 0ULL);
#else
    (void)window;
    memset(out, 0, sizeof(*out));
#endif
}

void lumo_ai_predict_feature_mlp(const float features[LUMO_AI_NUM_FEATURES],
                                 lumo_ai_pred_t *out)
{
#if LUMO_AI_USE_MLP
    uint64_t t0 = model_now_us();
    float x_in[LUMO_MLP_IN_FEATURES], h1[LUMO_MLP_HIDDEN1], h2[LUMO_MLP_HIDDEN2], logits[LUMO_AI_NUM_CLASSES];
    for (int i = 0; i < LUMO_MLP_IN_FEATURES; i++) {
        x_in[i] = (features[i] - LUMO_MLP_SCALER_MEAN[i]) / (LUMO_MLP_SCALER_STD[i] + 1e-6f);
    }
    for (int o = 0; o < LUMO_MLP_HIDDEN1; o++) {
        float acc = LUMO_MLP_FC1_B[o];
        for (int i = 0; i < LUMO_MLP_IN_FEATURES; i++) acc += x_in[i] * LUMO_MLP_FC1_W[o][i];
        h1[o] = acc > 0.0f ? acc : 0.0f;
    }
    for (int o = 0; o < LUMO_MLP_HIDDEN2; o++) {
        float acc = LUMO_MLP_FC2_B[o];
        for (int i = 0; i < LUMO_MLP_HIDDEN1; i++) acc += h1[i] * LUMO_MLP_FC2_W[o][i];
        h2[o] = acc > 0.0f ? acc : 0.0f;
    }
    for (int o = 0; o < LUMO_AI_NUM_CLASSES; o++) {
        float acc = LUMO_MLP_FC3_B[o];
        for (int i = 0; i < LUMO_MLP_HIDDEN2; i++) acc += h2[i] * LUMO_MLP_FC3_W[o][i];
        logits[o] = acc;
    }
    uint64_t t1 = model_now_us();
    softmax_5(logits, out->probs);
    out->pred_class = argmax_5(out->probs, &out->confidence_pct);
    out->latency_us = (uint32_t)(t1 >= t0 ? (t1 - t0) : 0ULL);
#else
    (void)features;
    memset(out, 0, sizeof(*out));
#endif
}

void lumo_ai_predict_feature_rf(const float features[LUMO_AI_NUM_FEATURES],
                                lumo_ai_pred_t *out)
{
#if LUMO_AI_USE_RF
    uint64_t t0 = model_now_us();
    float acc[LUMO_AI_NUM_CLASSES] = {0.0f};
    for (int t = 0; t < LUMO_RF_NUM_TREES; t++) {
        int node = (int)LUMO_RF_TREE_OFFSET[t];
        while (LUMO_RF_FEATURE[node] >= 0) {
            int f_idx = (int)LUMO_RF_FEATURE[node];
            node = (features[f_idx] <= LUMO_RF_THRESHOLD[node])
                 ? (int)LUMO_RF_LEFT[node] : (int)LUMO_RF_RIGHT[node];
        }
        int leaf_idx = (int)LUMO_RF_LEFT[node];
        for (int c = 0; c < LUMO_AI_NUM_CLASSES; c++) acc[c] += (float)LUMO_RF_LEAF_PROBS[leaf_idx][c] / 255.0f;
    }
    const float inv_t = 1.0f / (float)LUMO_RF_NUM_TREES;
    for (int c = 0; c < LUMO_AI_NUM_CLASSES; c++) out->probs[c] = acc[c] * inv_t;
    uint64_t t1 = model_now_us();
    out->pred_class = argmax_5(out->probs, &out->confidence_pct);
    out->latency_us = (uint32_t)(t1 >= t0 ? (t1 - t0) : 0ULL);
#else
    (void)features;
    memset(out, 0, sizeof(*out));
#endif
}
