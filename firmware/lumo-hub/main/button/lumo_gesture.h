#pragma once

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_GESTURE_SHORT_MIN_MS      50U
#define LUMO_GESTURE_SHORT_MAX_MS      600U
#define LUMO_GESTURE_VOICE_MIN_MS      700U
#define LUMO_GESTURE_VOICE_MAX_MS      4500U
#define LUMO_GESTURE_SOS_HOLD_MS       5000U
#define LUMO_GESTURE_GRACE_CANCEL_MS   50U
#define LUMO_GESTURE_ALARM_MUTE_MS     2000U
#define LUMO_GESTURE_TRIPLE_WINDOW_MS  1500U
#define LUMO_GESTURE_TRIPLE_GAP_MS     450U

typedef enum {
    LUMO_MODE_IDLE = 0,
    LUMO_MODE_GRACE_PERIOD,
    LUMO_MODE_ALARM_RED,
    LUMO_MODE_BAND_PAIR,
} lumo_hub_mode_t;

typedef enum {
    LUMO_GESTURE_NONE = 0,
    LUMO_GESTURE_SHORT_CHECKIN,
    LUMO_GESTURE_VOICE_START,
    LUMO_GESTURE_VOICE_STOP_AND_SEND,
    LUMO_GESTURE_VOICE_ABORT,
    LUMO_GESTURE_SOS_TRIGGER,
    LUMO_GESTURE_CANCEL_GRACE,
    LUMO_GESTURE_MUTE_ALARM_LOCAL,
    LUMO_GESTURE_TRIPLE_CLICK_PAIR,
} lumo_gesture_event_t;

typedef struct {
    bool was_pressed;
    bool consumed;
    bool voice_active;
    bool voice_aborted;
    uint32_t press_start_ms;
    uint8_t short_click_count;
    uint32_t first_click_ms;
    uint32_t last_click_release_ms;
} lumo_gesture_fsm_t;

void lumo_gesture_init(lumo_gesture_fsm_t *fsm);
void lumo_gesture_reset_press(lumo_gesture_fsm_t *fsm);
lumo_gesture_event_t lumo_gesture_step(lumo_gesture_fsm_t *fsm,
                                       bool pressed,
                                       uint32_t now_ms,
                                       lumo_hub_mode_t mode,
                                       bool allow_band_pair);
const char *lumo_gesture_event_name(lumo_gesture_event_t ev);

#ifdef __cplusplus
}
#endif
