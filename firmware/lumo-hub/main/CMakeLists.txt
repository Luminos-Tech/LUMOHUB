# =============================================================
# Lumo Hub v2.1 build — MODE selector
#   full            -> production/dev Hub v2 runtime (no OLED)
#   button_test     -> GPIO42 Spec §2.3 gesture bench test
#   debug_wifi_only -> Wi-Fi + Captive Portal debug
#   audio_test      -> LittleFS + I2S speaker endurance test
# =============================================================

set(MODE "full" CACHE STRING "Build mode: full | button_test | debug_wifi_only | audio_test")

if(MODE STREQUAL "button_test")
    idf_component_register(
        SRCS
            "button_test_main.c"
            "button/button.c"
            "button/lumo_gesture.c"
        INCLUDE_DIRS
            "."
            "button"
        REQUIRES
            esp_driver_gpio
            esp_timer
            freertos
    )

elseif(MODE STREQUAL "debug_wifi_only")
    idf_component_register(
        SRCS
            "debug_wifi_only.c"
            "device_control/device_control.c"
            "wifi/web_portal.c"
            "wifi/wifi_manager.c"
        INCLUDE_DIRS
            "."
            "wifi"
        REQUIRES
            esp_wifi
            esp_http_server
            nvs_flash
            esp_netif
            esp_app_format
            esp_timer
    )

elseif(MODE STREQUAL "audio_test")
    idf_component_register(
        SRCS
            "audio_test_main.c"
            "audio/audio_player.c"
            "storage/lumo_storage.c"
        INCLUDE_DIRS
            "."
            "audio"
            "storage"
        REQUIRES
            esp_driver_i2s
            esp_partition
            esp_timer
            nvs_flash
            esp_app_format
            spi_flash
    )

elseif(MODE STREQUAL "full")
    # Zero-UI: OLED module removed permanently since v0.5.1-test-no-oled
    idf_component_register(
        SRCS
            "Lumo-LuminosTech.c"
            "lumo_runtime.c"
            "storage/lumo_storage.c"
            "hw/lumo_hw.c"
            "hw/lumo_led_rmt.c"
            "audio/audio_player.c"
            "button/button.c"
            "button/lumo_gesture.c"
            "ble/lumo_band_central.c"
            "ble/lumo_band_gatt.c"
            "ble/lumo_band_policy.c"
            "ble/lumo_band_state.c"
            "ble/lumo_imu_ai.c"
            "ble/lumo_imu_ai_models.c"
            "wifi/lumo_ble_prov.c"
            "wifi/lumo_ble_prov_fsm.c"
            "wifi/web_portal.c"
            "wifi/wifi_manager.c"
            "device_control/device_control.c"
            "net/lumo_hmac.c"
            "net/lumo_wav_verify.c"
            "net/lumo_config_store.c"
            "net/lumo_event_queue.c"
            "net/lumo_time.c"
            "net/lumo_uplink.c"
            "net/lumo_lte_pppos.c"
            "ota/lumo_ota_policy.c"
            "ota/lumo_ota.c"
            "net/lumo_http_v2.c"
            "net/lumo_voice_sync.c"
            "net/lumo_ws_codec.c"
            "net/lumo_ws_v2.c"
            "fsm/lumo_audio_worker.c"
            "fsm/lumo_hub_fsm.c"
            "mic/mic.c"
            "record/record.c"
        INCLUDE_DIRS
            "."
            "storage"
            "hw"
            "audio"
            "button"
            "ble"
            "wifi"
            "net"
            "ota"
            "fsm"
        REQUIRES
            esp_driver_i2s
            esp_driver_gpio
            esp_driver_rmt
            esp_driver_uart
            app_update
            esp_https_ota
            esp_adc
            esp_timer
            esp_http_server
            esp_netif
            esp_partition
            nvs_flash
            esp_app_format
            esp_wifi
            spi_flash
            esp_http_client
            mbedtls
            bt
            wifi_provisioning
            protocomm
    )
    target_compile_definitions(${COMPONENT_LIB} PRIVATE LUMO_DEVICE_CONTROL_ENABLED=1)

else()
    message(FATAL_ERROR "Unknown MODE='${MODE}'. Use 'full', 'button_test', 'debug_wifi_only', or 'audio_test'.")
endif()
