/**
 * @file lumo_lte_pppos.c
 * @brief A7670C / Air780E 4G LTE UART (GPIO 18/19/20) PPPoS & Wi-Fi failover supervisor.
 */
#include "net/lumo_lte_pppos.h"

#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "sdkconfig.h"
#include "driver/gpio.h"
#include "driver/uart.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_netif_ppp.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/semphr.h"

#include "net/lumo_time.h"
#include "wifi/wifi_manager.h"

static const char *TAG = "LTE_PPPOS";
static lumo_uplink_fsm_t s_fsm;
static _Atomic(lumo_uplink_type_t) s_active_uplink = LUMO_UPLINK_NONE;
static atomic_bool s_lte_up;
static volatile int s_lte_rssi_dbm = -95;

static uint64_t now_ms(void) { return (uint64_t)(esp_timer_get_time() / 1000ULL); }

#if CONFIG_LUMO_LTE_ENABLED
#define LTE_UART_NUM    UART_NUM_1
#define LTE_RX_BUF_SZ   2048

typedef struct {
    esp_netif_driver_base_t base;
} ppp_uart_driver_t;

static esp_netif_t *s_ppp_netif = NULL;
static ppp_uart_driver_t s_ppp_drv;
static bool s_uart_ready = false;
static SemaphoreHandle_t s_uart_mutex;
static bool s_ppp_dialed = false;
static uint64_t s_ppp_dial_ms = 0;
static volatile bool s_ppp_lost = false;

static int parse_csq_rssi_arg(const char *s)
{
    if (!s) return 99;
    while (*s == ' ' || *s == '\t') s++;
    char *end = NULL;
    long val = strtol(s, &end, 10);
    if (end == s || val < 0L || val > 99L) return 99;
    return (int)val;
}

static esp_err_t ppp_transmit(void *h, void *buffer, size_t len)
{
    (void)h;
    if (!s_uart_ready || !buffer || len == 0U || !s_uart_mutex ||
        xSemaphoreTake(s_uart_mutex, pdMS_TO_TICKS(200)) != pdTRUE) return ESP_FAIL;
    int wr = uart_write_bytes(LTE_UART_NUM, (const char *)buffer, len);
    xSemaphoreGive(s_uart_mutex);
    return (wr == (int)len) ? ESP_OK : ESP_FAIL;
}

static esp_err_t ppp_post_attach(esp_netif_t *netif, void *args)
{
    esp_netif_driver_ifconfig_t cfg = {
        .handle = args,
        .transmit = ppp_transmit,
        .driver_free_rx_buffer = NULL,
    };
    return esp_netif_set_driver_config(netif, &cfg);
}

static void ppp_ip_event_handler(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg; (void)base; (void)data;
    if (id == IP_EVENT_PPP_GOT_IP) {
        ip_event_got_ip_t *ev = (ip_event_got_ip_t *)data;
        atomic_store(&s_lte_up, true);
        s_ppp_lost = false;
        lumo_time_on_ppp_got_ip();
        if (ev) ESP_LOGI(TAG, "4G PPPoS GOT IP: " IPSTR, IP2STR(&ev->ip_info.ip));
    } else if (id == IP_EVENT_PPP_LOST_IP) {
        atomic_store(&s_lte_up, false);
        s_ppp_lost = true;
        ESP_LOGW(TAG, "4G PPPoS lost IP");
    }
}

static bool send_at_expect(const char *cmd, const char *expect, char *out, size_t out_sz, uint32_t wait_ms)
{
    if (!s_uart_mutex || xSemaphoreTake(s_uart_mutex, pdMS_TO_TICKS(200)) != pdTRUE) return false;
    (void)uart_flush_input(LTE_UART_NUM);
    uart_write_bytes(LTE_UART_NUM, cmd, strlen(cmd));
    uart_write_bytes(LTE_UART_NUM, "\r\n", 2);

    bool found = false;
    size_t used = 0;
    uint64_t deadline = now_ms() + wait_ms;
    while (now_ms() < deadline && used + 1U < out_sz) {
        int n = uart_read_bytes(LTE_UART_NUM, (uint8_t *)(out + used),
                                (uint32_t)(out_sz - 1U - used), pdMS_TO_TICKS(100));
        if (n > 0) {
            used += (size_t)n;
            out[used] = '\0';
            if (expect && strstr(out, expect) != NULL) { found = true; break; }
        }
    }
    xSemaphoreGive(s_uart_mutex);
    return found;
}

static void lte_pulse_pwrkey(void)
{
    gpio_config_t pwr = {
        .pin_bit_mask = (1ULL << CONFIG_LUMO_LTE_PWRKEY_GPIO),
        .mode = GPIO_MODE_OUTPUT,
    };
    (void)gpio_config(&pwr);
    (void)gpio_set_level(CONFIG_LUMO_LTE_PWRKEY_GPIO, 1);
    vTaskDelay(pdMS_TO_TICKS(1200));
    (void)gpio_set_level(CONFIG_LUMO_LTE_PWRKEY_GPIO, 0);
    vTaskDelay(pdMS_TO_TICKS(2500));
}

static void init_lte_hardware(void)
{
    if (s_uart_ready) return;
    if (!s_uart_mutex) s_uart_mutex = xSemaphoreCreateMutex();
    if (!s_uart_mutex) return;
    const uart_config_t ucfg = {
        .baud_rate = CONFIG_LUMO_LTE_UART_BAUD,
        .data_bits = UART_DATA_8_BITS,
        .parity = UART_PARITY_DISABLE,
        .stop_bits = UART_STOP_BITS_1,
        .flow_ctrl = UART_HW_FLOWCTRL_DISABLE,
        .source_clk = UART_SCLK_DEFAULT,
    };
    if (uart_driver_install(LTE_UART_NUM, LTE_RX_BUF_SZ, 0, 0, NULL, 0) != ESP_OK ||
        uart_param_config(LTE_UART_NUM, &ucfg) != ESP_OK ||
        uart_set_pin(LTE_UART_NUM, CONFIG_LUMO_LTE_TX_GPIO, CONFIG_LUMO_LTE_RX_GPIO,
                     UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE) != ESP_OK) {
        ESP_LOGW(TAG, "LTE UART1 init failed");
        return;
    }
    esp_netif_config_t ppp_cfg = ESP_NETIF_DEFAULT_PPP();
    s_ppp_netif = esp_netif_new(&ppp_cfg);
    if (!s_ppp_netif) {
        (void)uart_driver_delete(LTE_UART_NUM);
        return;
    }
    s_ppp_drv.base.post_attach = ppp_post_attach;
    if (esp_netif_attach(s_ppp_netif, &s_ppp_drv) != ESP_OK) {
        esp_netif_destroy(s_ppp_netif);
        s_ppp_netif = NULL;
        (void)uart_driver_delete(LTE_UART_NUM);
        return;
    }
    (void)esp_event_handler_register(IP_EVENT, IP_EVENT_PPP_GOT_IP, &ppp_ip_event_handler, NULL);
    (void)esp_event_handler_register(IP_EVENT, IP_EVENT_PPP_LOST_IP, &ppp_ip_event_handler, NULL);
    s_uart_ready = true;
}

static bool start_lte_pppos(void)
{
    init_lte_hardware();
    if (!s_uart_ready || !s_ppp_netif) return false;
    if (s_ppp_dialed) return true;
    char resp[192] = {0};
    if (!send_at_expect("AT", "OK", resp, sizeof(resp), 800)) {
        lte_pulse_pwrkey();
        if (!send_at_expect("AT", "OK", resp, sizeof(resp), 1500)) {
            ESP_LOGW(TAG, "No 4G modem detected on UART TX=%d RX=%d",
                     CONFIG_LUMO_LTE_TX_GPIO, CONFIG_LUMO_LTE_RX_GPIO);
            return false;
        }
    }
    (void)send_at_expect("ATE0", "OK", resp, sizeof(resp), 500);
    if (send_at_expect("AT+CSQ", "+CSQ:", resp, sizeof(resp), 500)) {
        const char *p = strstr(resp, "+CSQ:");
        if (p) s_lte_rssi_dbm = lumo_lte_csq_to_dbm(parse_csq_rssi_arg(p + 5));
    }
    char apn_cmd[96];
    snprintf(apn_cmd, sizeof(apn_cmd), "AT+CGDCONT=1,\"IP\",\"%s\"", CONFIG_LUMO_LTE_APN);
    (void)send_at_expect(apn_cmd, "OK", resp, sizeof(resp), 1000);
    if (send_at_expect("ATD*99#", "CONNECT", resp, sizeof(resp), 5000)) {
        s_ppp_dialed = true;
        s_ppp_dial_ms = now_ms();
        s_ppp_lost = false;
        esp_netif_action_start(s_ppp_netif, NULL, 0, NULL);
        esp_netif_action_connected(s_ppp_netif, NULL, 0, NULL);
        ESP_LOGI(TAG, "4G PPPoS dial CONNECT (rssi=%d dBm)", (int)s_lte_rssi_dbm);
        return true;
    } else {
        ESP_LOGW(TAG, "4G PPPoS ATD*99# failed (check SIM/APN)");
        return false;
    }
}

static void stop_lte_pppos(void)
{
    if (!s_ppp_dialed || !s_ppp_netif) return;
    esp_netif_action_disconnected(s_ppp_netif, NULL, 0, NULL);
    esp_netif_action_stop(s_ppp_netif, NULL, 0, NULL);
    /* Return modem from PPP data state to AT command mode */
    vTaskDelay(pdMS_TO_TICKS(1100));
    if (xSemaphoreTake(s_uart_mutex, pdMS_TO_TICKS(200)) == pdTRUE) {
        (void)uart_write_bytes(LTE_UART_NUM, "+++", 3);
        xSemaphoreGive(s_uart_mutex);
    }
    vTaskDelay(pdMS_TO_TICKS(1100));
    char resp[64] = {0};
    (void)send_at_expect("ATH", "OK", resp, sizeof(resp), 1000);
    s_ppp_dialed = false;
    s_ppp_dial_ms = 0;
    s_ppp_lost = false;
    atomic_store(&s_lte_up, false);
}

static void uplink_supervisor_task(void *arg)
{
    (void)arg;
    uint8_t rx_buf[512];
    uint64_t last_signal_check = 0;
    for (;;) {
        if (s_ppp_dialed && s_uart_ready && s_ppp_netif) {
            int n = uart_read_bytes(LTE_UART_NUM, rx_buf, sizeof(rx_buf), pdMS_TO_TICKS(100));
            if (n > 0) (void)esp_netif_receive(s_ppp_netif, rx_buf, (size_t)n, NULL);
        } else {
            vTaskDelay(pdMS_TO_TICKS(500));
        }
        uint64_t t_now = now_ms();
        // UART carries only PPP frames while a data session is active.
        if (s_uart_ready && !s_ppp_dialed && t_now - last_signal_check >= 60000U) {
            last_signal_check = t_now;
            char resp[64] = {0};
            if (send_at_expect("AT+CSQ", "OK", resp, sizeof(resp), 500)) {
                const char *csq = strstr(resp, "+CSQ:");
                if (csq) s_lte_rssi_dbm = lumo_lte_csq_to_dbm(parse_csq_rssi_arg(csq + 5));
            }
        }
        const bool lte_is_up = atomic_load(&s_lte_up);
        if (s_ppp_dialed && !lte_is_up &&
            (s_ppp_lost || (s_ppp_dial_ms > 0ULL && t_now - s_ppp_dial_ms >= 30000ULL))) {
            ESP_LOGW(TAG, "4G PPPoS link down/timeout; tearing down for retry");
            stop_lte_pppos();
            s_fsm.lte_requested = false;
            s_fsm.wifi_down_since_ms = t_now;
        }
        lumo_uplink_action_t act = lumo_uplink_fsm_step(
            &s_fsm, wifi_is_connected(), atomic_load(&s_lte_up), t_now);
        atomic_store(&s_active_uplink, s_fsm.active);
        if (act == LUMO_UPLINK_ACT_START_LTE) {
            if (!start_lte_pppos()) {
                s_fsm.lte_requested = false;
                s_fsm.wifi_down_since_ms = t_now;
            }
        } else if (act == LUMO_UPLINK_ACT_STOP_LTE || act == LUMO_UPLINK_ACT_SWITCH_TO_WIFI) {
            stop_lte_pppos();
        }
    }
}
#endif

esp_err_t lumo_uplink_start_supervisor(void)
{
    wifi_manager_ensure_init();
#if CONFIG_LUMO_LTE_ENABLED
    lumo_uplink_fsm_init(&s_fsm, true);
    atomic_store(&s_active_uplink, s_fsm.active);
    if (xTaskCreatePinnedToCore(uplink_supervisor_task, "lte_uplink", 6144, NULL, 6, NULL, 0) != pdPASS) {
        return ESP_ERR_NO_MEM;
    }
    ESP_LOGI(TAG, "Uplink supervisor ready (LTE failover TX=%d RX=%d PWR=%d)",
             CONFIG_LUMO_LTE_TX_GPIO, CONFIG_LUMO_LTE_RX_GPIO, CONFIG_LUMO_LTE_PWRKEY_GPIO);
#else
    lumo_uplink_fsm_init(&s_fsm, false);
    atomic_store(&s_active_uplink, s_fsm.active);
    ESP_LOGI(TAG, "Uplink supervisor ready (Wi-Fi only mode)");
#endif
    return ESP_OK;
}

bool lumo_lte_is_connected(void) { return atomic_load(&s_lte_up); }
bool lumo_uplink_is_online(void) { return wifi_is_connected() || atomic_load(&s_lte_up); }

lumo_uplink_type_t lumo_uplink_get_active(void)
{
    const lumo_uplink_type_t active = atomic_load(&s_active_uplink);
    if (wifi_is_connected() && active != LUMO_UPLINK_LTE_4G) return LUMO_UPLINK_WIFI;
    if (atomic_load(&s_lte_up)) return LUMO_UPLINK_LTE_4G;
    return wifi_is_connected() ? LUMO_UPLINK_WIFI : LUMO_UPLINK_NONE;
}

uint32_t lumo_uplink_get_heartbeat_ms(void)
{
    return lumo_uplink_heartbeat_interval_ms(lumo_uplink_get_active());
}

int lumo_uplink_get_rssi_dbm(void)
{
    if (lumo_uplink_get_active() == LUMO_UPLINK_LTE_4G) return s_lte_rssi_dbm;
    wifi_ap_record_t ap = {0};
    return (esp_wifi_sta_get_ap_info(&ap) == ESP_OK) ? ap.rssi : -70;
}
