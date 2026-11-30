/**
 * @file lumo_imu_ai.h
 * @brief Configurable On-Hub TinyML IMU Fall & False-Alert Classifier (2 isolated slots).
 */
#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_AI_MODEL_MLP      1
#define LUMO_AI_MODEL_RF25     2
#define LUMO_AI_MODEL_CNN      3
#define LUMO_AI_MODEL_ENSEMBLE 4

#ifndef LUMO_AI_ACTIVE_MODEL
#define LUMO_AI_ACTIVE_MODEL LUMO_AI_MODEL_MLP
#endif

#define LUMO_AI_USE_MLP  (LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_MLP || LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_ENSEMBLE)
#define LUMO_AI_USE_RF   (LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_RF25 || LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_ENSEMBLE)
#define LUMO_AI_USE_CNN  (LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_CNN || LUMO_AI_ACTIVE_MODEL == LUMO_AI_MODEL_ENSEMBLE)

#define LUMO_AI_MAX_SLOTS    2U
#define LUMO_AI_WINDOW_LEN   30
#define LUMO_AI_CHANNELS     6
#define LUMO_AI_NUM_FEATURES 16

typedef enum {
    LUMO_WEAR_WRIST_BAND    = 0,
    LUMO_WEAR_CHEST_PENDANT = 1,
} lumo_wear_mode_t;

typedef enum {
    LUMO_AI_CLASS_NORMAL_ADL        = 0,
    LUMO_AI_CLASS_WRIST_SHOCK_FALSE = 1,
    LUMO_AI_CLASS_DEVICE_DROPPED    = 2,
    LUMO_AI_CLASS_SOFT_FALL_RECOVER = 3,
    LUMO_AI_CLASS_CRITICAL_FALL     = 4,
    LUMO_AI_NUM_CLASSES             = 5,
} lumo_ai_class_t;

typedef struct {
    lumo_ai_class_t pred_class;
    float probs[LUMO_AI_NUM_CLASSES];
    uint8_t confidence_pct;
    uint32_t latency_us;
} lumo_ai_pred_t;

typedef struct {
    lumo_ai_pred_t cnn;
    lumo_ai_pred_t mlp;
    lumo_ai_pred_t rf;
    lumo_ai_class_t final_class;
    float ensemble_probs[LUMO_AI_NUM_CLASSES];
    uint8_t final_confidence_pct;
    float features[LUMO_AI_NUM_FEATURES];
    float peak_g;
    float tilt_deg;
    float pulse_width_ratio;
    bool models_agree;
    bool should_suppress_alarm;
    bool should_trigger_voice_check;
    char commentary[188];
} lumo_ai_dual_result_t;

typedef struct {
    float ring[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS];
    uint8_t head;
    uint8_t count;
    uint8_t assigned_mac[6];
    bool has_mac;
    lumo_wear_mode_t wear_mode;
    bool pending_impact_eval;
    uint64_t pending_impact_ms;
    uint64_t last_sample_ms;
} lumo_ai_ctx_t;

extern lumo_ai_ctx_t g_ai_slots[LUMO_AI_MAX_SLOTS];

/* Isolated per-slot API (slot_idx in 0..LUMO_AI_MAX_SLOTS-1) */
void lumo_ai_slots_init(void);
void lumo_ai_slot_reset(uint8_t slot_idx);
void lumo_ai_slot_assign(uint8_t slot_idx, const uint8_t mac[6], lumo_wear_mode_t wear_mode);
void lumo_ai_slot_unassign(uint8_t slot_idx);
void lumo_ai_slot_push_sample(uint8_t slot_idx,
                              float ax_g, float ay_g, float az_g,
                              float gx_dps, float gy_dps, float gz_dps,
                              uint64_t timestamp_ms);
void lumo_ai_slot_push_raw_mpu6050(uint8_t slot_idx,
                                   int16_t ax_raw, int16_t ay_raw, int16_t az_raw,
                                   int16_t gx_raw, int16_t gy_raw, int16_t gz_raw,
                                   uint64_t timestamp_ms);
bool lumo_ai_slot_buffer_ready(uint8_t slot_idx);
uint8_t lumo_ai_slot_buffer_count(uint8_t slot_idx);
bool lumo_ai_slot_snapshot_window(uint8_t slot_idx,
                                  float out_window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                                  lumo_wear_mode_t *out_wear_mode);
bool lumo_ai_slot_evaluate_ring(uint8_t slot_idx, lumo_ai_dual_result_t *out);
bool lumo_ai_slot_ring_has_recent_peak(uint8_t slot_idx, float threshold_g);

/* Legacy slot-0 compatibility wrappers */
void lumo_ai_init(void);
void lumo_ai_reset_buffer(void);
void lumo_ai_push_sample(float ax_g, float ay_g, float az_g,
                         float gx_dps, float gy_dps, float gz_dps,
                         uint64_t timestamp_ms);
void lumo_ai_push_raw_mpu6050(int16_t ax_raw, int16_t ay_raw, int16_t az_raw,
                              int16_t gx_raw, int16_t gy_raw, int16_t gz_raw,
                              uint64_t timestamp_ms);
bool lumo_ai_buffer_ready(void);
uint8_t lumo_ai_buffer_count(void);
bool lumo_ai_evaluate_ring(lumo_ai_dual_result_t *out);
bool lumo_ai_ring_has_recent_peak(float threshold_g);

/* Model kernels & diagnostics */
void lumo_ai_extract_features(const float window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                              float out_features[LUMO_AI_NUM_FEATURES]);
void lumo_ai_predict_cnn(const float window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                         lumo_ai_pred_t *out);
void lumo_ai_predict_feature_mlp(const float features[LUMO_AI_NUM_FEATURES],
                                 lumo_ai_pred_t *out);
void lumo_ai_predict_feature_rf(const float features[LUMO_AI_NUM_FEATURES],
                                lumo_ai_pred_t *out);
void lumo_ai_evaluate_window(const float window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                             lumo_ai_dual_result_t *out);
void lumo_ai_evaluate_window_for_mode(const float window[LUMO_AI_WINDOW_LEN][LUMO_AI_CHANNELS],
                                      lumo_wear_mode_t wear_mode,
                                      lumo_ai_dual_result_t *out);
void lumo_ai_run_self_test(void);
const char *lumo_ai_class_name(lumo_ai_class_t cls);
const char *lumo_ai_active_model_name(void);
void lumo_ai_format_metrics(const lumo_ai_dual_result_t *res, char *buf, size_t buf_len);

#ifdef __cplusplus
}
#endif
