#include "lumo_gesture.h"

#include <string.h>

void lumo_gesture_init(lumo_gesture_fsm_t *fsm)
{
    if (fsm == NULL) {
        return;
    }
    memset(fsm, 0, sizeof(*fsm));
}

void lumo_gesture_reset_press(lumo_gesture_fsm_t *fsm)
{
    if (fsm == NULL) {
        return;
    }
    fsm->consumed = false;
    fsm->voice_active = false;
    fsm->voice_aborted = false;
    fsm->short_click_count = 0;
}

const char *lumo_gesture_event_name(lumo_gesture_event_t ev)
{
    switch (ev) {
    case LUMO_GESTURE_NONE:               return "NONE";
    case LUMO_GESTURE_SHORT_CHECKIN:      return "SHORT_CHECKIN";
    case LUMO_GESTURE_VOICE_START:        return "VOICE_START";
    case LUMO_GESTURE_VOICE_STOP_AND_SEND:return "VOICE_STOP_AND_SEND";
    case LUMO_GESTURE_VOICE_ABORT:        return "VOICE_ABORT";
    case LUMO_GESTURE_SOS_TRIGGER:        return "SOS_TRIGGER";
    case LUMO_GESTURE_CANCEL_GRACE:       return "CANCEL_GRACE";
    case LUMO_GESTURE_MUTE_ALARM_LOCAL:   return "MUTE_ALARM_LOCAL";
    case LUMO_GESTURE_TRIPLE_CLICK_PAIR:  return "TRIPLE_CLICK_PAIR";
    default:                              return "UNKNOWN";
    }
}

lumo_gesture_event_t lumo_gesture_step(lumo_gesture_fsm_t *fsm,
                                       bool pressed,
                                       uint32_t now_ms,
                                       lumo_hub_mode_t mode,
                                       bool allow_band_pair)
{
    if (fsm == NULL) {
        return LUMO_GESTURE_NONE;
    }

    if (pressed) {
        if (!fsm->was_pressed) {
            fsm->was_pressed = true;
            fsm->consumed = false;
            fsm->voice_active = false;
            fsm->voice_aborted = false;
            fsm->press_start_ms = now_ms;
        }

        const uint32_t held_ms = now_ms - fsm->press_start_ms;
        if (fsm->consumed) {
            return LUMO_GESTURE_NONE;
        }

        if (mode == LUMO_MODE_GRACE_PERIOD) {
            fsm->short_click_count = 0;
            if (held_ms >= LUMO_GESTURE_GRACE_CANCEL_MS) {
                fsm->consumed = true;
                return LUMO_GESTURE_CANCEL_GRACE;
            }
            return LUMO_GESTURE_NONE;
        }

        if (mode == LUMO_MODE_ALARM_RED) {
            fsm->short_click_count = 0;
            if (held_ms >= LUMO_GESTURE_ALARM_MUTE_MS) {
                fsm->consumed = true;
                return LUMO_GESTURE_MUTE_ALARM_LOCAL;
            }
            return LUMO_GESTURE_NONE;
        }

        /* IDLE or BAND_PAIR: >= 5.0s always triggers immediate SOS */
        if (held_ms >= LUMO_GESTURE_SOS_HOLD_MS) {
            fsm->consumed = true;
            fsm->voice_active = false;
            fsm->voice_aborted = false;
            fsm->short_click_count = 0;
            return LUMO_GESTURE_SOS_TRIGGER;
        }

        if (mode == LUMO_MODE_IDLE) {
            if (held_ms > LUMO_GESTURE_VOICE_MAX_MS && fsm->voice_active && !fsm->voice_aborted) {
                fsm->voice_aborted = true;
                fsm->voice_active = false;
                return LUMO_GESTURE_VOICE_ABORT;
            }
            if (held_ms >= LUMO_GESTURE_VOICE_MIN_MS && !fsm->voice_active && !fsm->voice_aborted) {
                fsm->voice_active = true;
                fsm->short_click_count = 0;
                return LUMO_GESTURE_VOICE_START;
            }
        }
        return LUMO_GESTURE_NONE;
    }

    /* Button is released */
    if (fsm->was_pressed) {
        fsm->was_pressed = false;
        const uint32_t dur_ms = now_ms - fsm->press_start_ms;

        if (fsm->consumed) {
            fsm->consumed = false;
            fsm->voice_active = false;
            fsm->voice_aborted = false;
            return LUMO_GESTURE_NONE;
        }

        if (fsm->voice_active) {
            fsm->voice_active = false;
            fsm->voice_aborted = false;
            if (dur_ms <= LUMO_GESTURE_VOICE_MAX_MS) {
                return LUMO_GESTURE_VOICE_STOP_AND_SEND;
            }
            return LUMO_GESTURE_VOICE_ABORT;
        }

        if (fsm->voice_aborted) {
            fsm->voice_aborted = false;
            return LUMO_GESTURE_NONE;
        }

        if ((mode == LUMO_MODE_IDLE || mode == LUMO_MODE_BAND_PAIR) &&
            dur_ms >= LUMO_GESTURE_SHORT_MIN_MS && dur_ms <= LUMO_GESTURE_SHORT_MAX_MS) {
            if (mode == LUMO_MODE_BAND_PAIR || !allow_band_pair) {
                fsm->short_click_count = 0;
                return LUMO_GESTURE_SHORT_CHECKIN;
            }
            if (fsm->short_click_count == 0 ||
                (now_ms - fsm->first_click_ms) > LUMO_GESTURE_TRIPLE_WINDOW_MS) {
                fsm->short_click_count = 1;
                fsm->first_click_ms = fsm->press_start_ms;
            } else {
                fsm->short_click_count++;
            }
            fsm->last_click_release_ms = now_ms;
            if (fsm->short_click_count >= 3U) {
                fsm->short_click_count = 0;
                return LUMO_GESTURE_TRIPLE_CLICK_PAIR;
            }
            return LUMO_GESTURE_NONE;
        }
        return LUMO_GESTURE_NONE;
    }

    /* Idle with pending short click(s) waiting for potential triple-click */
    if (fsm->short_click_count > 0) {
        if (mode != LUMO_MODE_IDLE || !allow_band_pair ||
            (now_ms - fsm->last_click_release_ms) >= LUMO_GESTURE_TRIPLE_GAP_MS ||
            (now_ms - fsm->first_click_ms) > LUMO_GESTURE_TRIPLE_WINDOW_MS) {
            fsm->short_click_count = 0;
            return LUMO_GESTURE_SHORT_CHECKIN;
        }
    }

    return LUMO_GESTURE_NONE;
}
