/*
 * button_test_main.c — GPIO42 Spec §2.3 gesture bench test
 */

#include <inttypes.h>
#include <stdbool.h>
#include <stdio.h>

#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include "button.h"
#include "lumo_gesture.h"

static const char *TAG = "BUTTON_TEST";

#define TEST_BUTTON_GPIO         GPIO_NUM_42
#define TEST_BUTTON_ACTIVE_LEVEL 0
#define TEST_BUTTON_DEBOUNCE_MS  30

void app_main(void)
{
    ESP_LOGI(TAG, "=== LUMO GPIO42 GESTURE TEST (Spec §2.3) ===");

    button_t btn;
    esp_err_t err = button_init(&btn, TEST_BUTTON_GPIO,
                                TEST_BUTTON_ACTIVE_LEVEL,
                                TEST_BUTTON_DEBOUNCE_MS);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "button_init failed: %s", esp_err_to_name(err));
        for (;;) {
            vTaskDelay(pdMS_TO_TICKS(1000));
        }
    }

    lumo_gesture_fsm_t gesture;
    lumo_gesture_init(&gesture);

    uint32_t last_print_ms = 0;
    while (1) {
        uint32_t now_ms = (uint32_t)(esp_timer_get_time() / 1000ULL);
        button_update(&btn, now_ms);

        lumo_gesture_event_t ev = lumo_gesture_step(
            &gesture, button_is_pressed(&btn), now_ms, LUMO_MODE_IDLE, true);
        if (ev != LUMO_GESTURE_NONE) {
            ESP_LOGW(TAG, ">>> GESTURE: %s at t=%" PRIu32 "ms",
                     lumo_gesture_event_name(ev), now_ms);
            fflush(stdout);
        }

        if (now_ms - last_print_ms >= 2000) {
            ESP_LOGI(TAG, "[HEARTBEAT] raw=GPIO%u=%d stable=%s held=%" PRIu32 "ms",
                     (unsigned)TEST_BUTTON_GPIO,
                     gpio_get_level(TEST_BUTTON_GPIO),
                     button_is_pressed(&btn) ? "PRESSED" : "released",
                     button_current_press_ms(&btn, now_ms));
            last_print_ms = now_ms;
        }

        vTaskDelay(pdMS_TO_TICKS(10));
    }
}
