#pragma once

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

void lumo_time_init(void);
void lumo_time_on_ppp_got_ip(void);
bool lumo_time_is_synced(void);
int64_t lumo_time_now_unix(void);
bool lumo_time_local_hhmm(uint16_t *out_min, uint32_t *out_yyyymmdd);

bool lumo_time_sync_http_fallback(const char *backend_base_url);
bool lumo_time_ensure_synced(const char *backend_base_url, uint32_t sntp_wait_ms);
bool lumo_time_force_resync(const char *backend_base_url);

#ifdef __cplusplus
}
#endif
