#include "device_control.h"
#include "esp_log.h"

void device_control_log(char level, const char *tag, const char *message)
{
    if (!tag || !message) return;
    if (level == 'E') ESP_LOGE(tag, "%s", message);
    else if (level == 'W') ESP_LOGW(tag, "%s", message);
    else ESP_LOGI(tag, "%s", message);
}
