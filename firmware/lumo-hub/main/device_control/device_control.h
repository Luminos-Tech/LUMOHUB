#pragma once

#ifdef __cplusplus
extern "C" {
#endif

/* Local ESP_LOG technical trace shim (no legacy v1 WebSocket or shared server log). */
void device_control_log(char level, const char *tag, const char *message);

#ifdef __cplusplus
}
#endif
