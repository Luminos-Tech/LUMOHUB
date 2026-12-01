#include "lumo_ws_v2.h"

#include <string.h>
#include "sdkconfig.h"
#include "cJSON.h"

#include "ble/lumo_band_central.h"
#include "ble/lumo_band_state.h"
#include "hw/lumo_hw.h"
#include "lumo_version.h"
#include "net/lumo_lte_pppos.h"
#include "net/lumo_uplink.h"
#include "storage/lumo_storage.h"

char *lumo_ws_codec_build_hello(const lumo_hub_config_t *cfg)
{
    const lumo_storage_profile_t *prof = lumo_storage_get_profile();
    cJSON *hello = cJSON_CreateObject();
    if (!hello) return NULL;
    cJSON_AddStringToObject(hello, "type", "hello");
    cJSON_AddStringToObject(hello, "serial_code", cfg->serial_code);
    cJSON_AddStringToObject(hello, "fw", LUMO_FW_VERSION_STRING);
    cJSON *caps = cJSON_AddArrayToObject(hello, "capabilities");
    cJSON_AddItemToArray(caps, cJSON_CreateString(prof->audio_capability));
    cJSON_AddItemToArray(caps, cJSON_CreateString("ble_2slot"));
    cJSON_AddItemToArray(caps, cJSON_CreateString("ble_prov_sec1"));
    cJSON_AddItemToArray(caps, cJSON_CreateString("ble_bonding"));
    cJSON_AddItemToArray(caps, cJSON_CreateString("littlefs"));
#ifdef CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE
    cJSON_AddItemToArray(caps, cJSON_CreateString("signed_ota"));
#endif
#ifdef CONFIG_LUMO_PROD_STRICT_TLS
    cJSON_AddItemToArray(caps, cJSON_CreateString("strict_tls"));
#endif
#ifdef CONFIG_LUMO_LTE_ENABLED
    cJSON_AddItemToArray(caps, cJSON_CreateString("lte_4g"));
#endif
    char *txt = cJSON_PrintUnformatted(hello);
    cJSON_Delete(hello);
    return txt;
}

char *lumo_ws_codec_build_heartbeat(void)
{
    int rssi = lumo_uplink_get_rssi_dbm();
    lumo_power_status_t pst;
    lumo_hw_read_power_detail(&pst);

    cJSON *hb = cJSON_CreateObject();
    if (!hb) return NULL;
    cJSON_AddStringToObject(hb, "type", "heartbeat");
    cJSON_AddStringToObject(hb, "connection_type",
                            lumo_uplink_connection_type_str(lumo_uplink_get_active()));
    cJSON_AddNumberToObject(hb, "rssi_dbm", rssi);
    cJSON_AddNumberToObject(hb, "battery_pct", pst.battery_pct);
    cJSON_AddBoolToObject(hb, "is_charging_ac", pst.is_charging_ac);
    cJSON_AddBoolToObject(hb, "mic_muted_hw", pst.mic_muted_hw);

    lumo_band_slot_t slots[LUMO_BAND_MAX_SLOTS];
    lumo_band_slots_snapshot(slots);
    cJSON *bands = cJSON_AddArrayToObject(hb, "bands");
    for (uint8_t i = 0; i < LUMO_BAND_MAX_SLOTS; i++) {
        if (!slots[i].configured) continue;
        char mac_str[18];
        lumo_ble_mac_format(slots[i].mac, mac_str);
        cJSON *b = cJSON_CreateObject();
        cJSON_AddNumberToObject(b, "slot", i + 1);
        cJSON_AddStringToObject(b, "mac", mac_str);
        cJSON_AddBoolToObject(b, "connected", slots[i].ble_connected);
        if (slots[i].last_update_ms > 0ULL || slots[i].ble_connected) {
            cJSON_AddNumberToObject(b, "battery_pct", slots[i].battery);
        } else {
            cJSON_AddNullToObject(b, "battery_pct");
        }
        cJSON_AddNumberToObject(b, "steps", slots[i].steps);
        cJSON_AddNumberToObject(b, "activity_min", slots[i].activity_minutes);
        cJSON_AddItemToArray(bands, b);
    }
    char *txt = cJSON_PrintUnformatted(hb);
    cJSON_Delete(hb);
    return txt;
}

void lumo_ws_codec_apply_sync_config(lumo_hub_config_t *cfg, const cJSON *msg)
{
    lumo_hub_config_t settings;
    lumo_config_snapshot(cfg, &settings);
    const cJSON *vol = cJSON_GetObjectItemCaseSensitive(msg, "speaker_volume");
    const cJSON *led = cJSON_GetObjectItemCaseSensitive(msg, "led_brightness");
    const cJSON *grace = cJSON_GetObjectItemCaseSensitive(msg, "grace_period_sec");
    const cJSON *qh = cJSON_GetObjectItemCaseSensitive(msg, "quiet_hours");
    const cJSON *wl = cJSON_GetObjectItemCaseSensitive(msg, "band_whitelist");

    if (cJSON_IsNumber(vol) && vol->valueint >= 0 && vol->valueint <= 100) settings.speaker_volume = (uint8_t)vol->valueint;
    if (cJSON_IsNumber(led) && led->valueint >= 0 && led->valueint <= 100) settings.led_brightness = (uint8_t)led->valueint;
    if (cJSON_IsNumber(grace) && grace->valueint >= 10 && grace->valueint <= 30) settings.grace_period_sec = (uint8_t)grace->valueint;
    if (cJSON_IsObject(qh)) {
        const cJSON *en = cJSON_GetObjectItemCaseSensitive(qh, "enabled");
        const cJSON *st = cJSON_GetObjectItemCaseSensitive(qh, "start");
        const cJSON *ed = cJSON_GetObjectItemCaseSensitive(qh, "end");
        if (cJSON_IsBool(en)) settings.quiet_hours_enabled = cJSON_IsTrue(en);
        uint16_t mins = 0;
        if (cJSON_IsString(st) && lumo_parse_hhmm(st->valuestring, &mins)) settings.quiet_start_min = mins;
        if (cJSON_IsString(ed) && lumo_parse_hhmm(ed->valuestring, &mins)) settings.quiet_end_min = mins;
    }
    if (cJSON_IsArray(wl)) {
        memset(settings.bands, 0, sizeof(settings.bands));
        cJSON *entry = NULL;
        cJSON_ArrayForEach(entry, wl) {
            const cJSON *slot_j = cJSON_GetObjectItemCaseSensitive(entry, "slot");
            const cJSON *mac_j = cJSON_GetObjectItemCaseSensitive(entry, "mac");
            const cJSON *wm_j = cJSON_GetObjectItemCaseSensitive(entry, "wear_mode");
            if (!cJSON_IsNumber(slot_j) || !cJSON_IsString(mac_j)) continue;
            int sl = slot_j->valueint;
            if (sl != 1 && sl != 2) continue;
            uint8_t mac[6];
            if (!lumo_ble_mac_parse(mac_j->valuestring, mac)) continue;
            lumo_band_whitelist_entry_t *dst = &settings.bands[sl - 1];
            dst->slot = (uint8_t)sl;
            memcpy(dst->mac, mac, 6);
            dst->wear_mode = (cJSON_IsString(wm_j) && strcmp(wm_j->valuestring, "chest_pendant") == 0)
                           ? LUMO_WEAR_CHEST_PENDANT : LUMO_WEAR_WRIST_BAND;
            dst->active = true;
        }
        lumo_band_central_apply_whitelist(settings.bands, LUMO_BAND_MAX_SLOTS);
    }
    lumo_config_update_settings(cfg, &settings);
    (void)lumo_config_store_save(&settings);
}
