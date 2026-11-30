#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define LUMO_EVENT_QUEUE_CAP 32U

typedef enum {
    LUMO_QEV_CHECKIN = 1,
    LUMO_QEV_SAFETY  = 2,
    LUMO_QEV_LOCAL_ACK = 3,
    LUMO_QEV_BAND_DISCOVERED = 4,
} lumo_qev_type_t;

typedef enum {
    LUMO_SAFETY_CRITICAL_FALL = 1,
    LUMO_SAFETY_SOFT_FALL     = 2,
    LUMO_SAFETY_SOS_BUTTON    = 3,
} lumo_safety_kind_t;

typedef struct {
    lumo_qev_type_t kind;
    char event_uuid[40];
    int64_t occurred_at;
    uint64_t created_uptime_ms;
    char source[16]; /* "hub_button" or "voice_reply" */
    lumo_safety_kind_t safety_kind;
    uint8_t band_slot; /* 0 = none, 1 or 2 */
    int8_t ai_class;   /* -1 = null, 0..4 */
    int16_t ai_conf_pct; /* -1 = null, 0..100 */
    char band_mac[18];
    char band_name[24];
    int8_t band_rssi_dbm;
} lumo_queued_event_t;

void lumo_event_queue_init(const char *persist_path_or_null);
size_t lumo_event_queue_count(void);
bool lumo_event_queue_push(const lumo_queued_event_t *ev);
bool lumo_event_queue_peek(lumo_queued_event_t *out);
bool lumo_event_queue_pop(lumo_queued_event_t *out);
void lumo_event_queue_clear(void);

bool lumo_event_queue_format_json(const lumo_queued_event_t *ev,
                                  uint64_t now_uptime_ms,
                                  char *out,
                                  size_t out_len);

#ifdef __cplusplus
}
#endif
