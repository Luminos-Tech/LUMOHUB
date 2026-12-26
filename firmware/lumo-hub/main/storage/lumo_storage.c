#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif
#include "lumo_storage.h"

#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#ifdef ESP_PLATFORM
#include "esp_littlefs.h"
#include "esp_log.h"
#include "esp_partition.h"
#endif

#ifdef ESP_PLATFORM
static const char *TAG = "LUMO_STORAGE";
#endif

static const char *const k_slot_keys[LUMO_VOICE_SLOT_COUNT] = {
    "greeting",
    "health",
    "checkin",
    "medicine",
};

static lumo_storage_profile_t s_active_profile = {
    .is_prod_16mb = false,
    .partition_bytes = 0x270000U,
    .codec_name = "pcm_16k",
    .audio_capability = "audio_16k",
    .max_sample_rate = LUMO_DEV_4MB_MAX_RATE_HZ,
    .max_duration_sec = LUMO_DEV_4MB_MAX_SEC,
    .max_pcm_bytes = LUMO_DEV_4MB_MAX_PCM_BYTES,
};

static char s_root_dir[96] = LUMO_STORAGE_MOUNT_PATH;
static bool s_mounted = false;

static void ensure_dir(const char *path)
{
    struct stat st;
    if (stat(path, &st) == 0) {
        return;
    }
    (void)mkdir(path, 0755);
}

void lumo_storage_profile_for_size(size_t partition_bytes, lumo_storage_profile_t *out)
{
    if (out == NULL) return;
    memset(out, 0, sizeof(*out));
    out->partition_bytes = partition_bytes;
    if (partition_bytes >= LUMO_PROFILE_PROD_MIN_BYTES) {
        out->is_prod_16mb = true;
        out->codec_name = "pcm_24k";
        out->audio_capability = "audio_24k";
        out->max_sample_rate = LUMO_PROD_16MB_MAX_RATE_HZ;
        out->max_duration_sec = LUMO_PROD_16MB_MAX_SEC;
        out->max_pcm_bytes = LUMO_PROD_16MB_MAX_PCM_BYTES;
    } else {
        out->is_prod_16mb = false;
        out->codec_name = "pcm_16k";
        out->audio_capability = "audio_16k";
        out->max_sample_rate = LUMO_DEV_4MB_MAX_RATE_HZ;
        out->max_duration_sec = LUMO_DEV_4MB_MAX_SEC;
        out->max_pcm_bytes = LUMO_DEV_4MB_MAX_PCM_BYTES;
    }
}

lumo_voice_slot_t lumo_storage_voice_slot_from_key(const char *slot_key)
{
    if (slot_key == NULL) return LUMO_VOICE_SLOT_INVALID;
    for (int i = 0; i < LUMO_VOICE_SLOT_COUNT; i++) {
        if (strcmp(slot_key, k_slot_keys[i]) == 0) return (lumo_voice_slot_t)i;
    }
    return LUMO_VOICE_SLOT_INVALID;
}

const char *lumo_storage_voice_slot_key(lumo_voice_slot_t slot)
{
    return (slot >= 0 && slot < LUMO_VOICE_SLOT_COUNT) ? k_slot_keys[(int)slot] : NULL;
}

void lumo_storage_set_root_for_test(const char *root_dir)
{
    snprintf(s_root_dir, sizeof(s_root_dir), "%s",
             (root_dir && root_dir[0]) ? root_dir : LUMO_STORAGE_MOUNT_PATH);
}

const char *lumo_storage_root_dir(void) { return s_root_dir; }

static bool format_slot_path(const char *fmt, lumo_voice_slot_t slot, char *out, size_t out_len)
{
    const char *key = lumo_storage_voice_slot_key(slot);
    if (!key || !out || out_len == 0) return false;
    int n = snprintf(out, out_len, fmt, s_root_dir, key);
    return n > 0 && (size_t)n < out_len;
}

bool lumo_storage_voice_path(lumo_voice_slot_t slot, char *out, size_t out_len)
{
    return format_slot_path("%s/voices/%s.wav", slot, out, out_len);
}

bool lumo_storage_voice_sha_path(lumo_voice_slot_t slot, char *out, size_t out_len)
{
    return format_slot_path("%s/voices/%s.sha", slot, out, out_len);
}

bool lumo_storage_voice_tmp_path(lumo_voice_slot_t slot, char *out, size_t out_len)
{
    return format_slot_path("%s/tmp/voice_%s.tmp", slot, out, out_len);
}

bool lumo_storage_validate_voice_params(const lumo_storage_profile_t *profile,
                                        uint32_t sample_rate,
                                        uint32_t pcm_bytes)
{
    if (profile == NULL) profile = &s_active_profile;
    if (sample_rate != 16000U && sample_rate != 24000U) return false;
    if (sample_rate > profile->max_sample_rate) return false;
    if ((pcm_bytes % 2U) != 0U) return false;
    if (pcm_bytes < sample_rate) return false; /* >= 500ms mono PCM16 */
    return pcm_bytes <= profile->max_pcm_bytes;
}

esp_err_t lumo_storage_init(void)
{
#ifdef ESP_PLATFORM
    if (s_mounted) {
        return ESP_OK;
    }
    const esp_partition_t *part = esp_partition_find_first(
        ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_DATA_LITTLEFS, LUMO_STORAGE_PARTITION_LABEL);
    size_t part_size = part != NULL ? part->size : 0x270000U;
    lumo_storage_profile_for_size(part_size, &s_active_profile);

    const esp_vfs_littlefs_conf_t conf = {
        .base_path = LUMO_STORAGE_MOUNT_PATH,
        .partition_label = LUMO_STORAGE_PARTITION_LABEL,
        .format_if_mount_failed = true,
        .dont_mount = false,
    };
    esp_err_t err = esp_vfs_littlefs_register(&conf);
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "LittleFS mount failed: %s", esp_err_to_name(err));
        return err;
    }
    s_mounted = true;

    char dir_path[128];
    snprintf(dir_path, sizeof(dir_path), "%s/voices", s_root_dir);
    ensure_dir(dir_path);
    snprintf(dir_path, sizeof(dir_path), "%s/tmp", s_root_dir);
    ensure_dir(dir_path);

    size_t total = 0, used = 0;
    if (esp_littlefs_info(LUMO_STORAGE_PARTITION_LABEL, &total, &used) == ESP_OK) {
        ESP_LOGI(TAG, "LittleFS mounted at %s (profile=%s max=%us total=%u used=%u)",
                 LUMO_STORAGE_MOUNT_PATH,
                 s_active_profile.codec_name,
                 (unsigned)s_active_profile.max_duration_sec,
                 (unsigned)total,
                 (unsigned)used);
    }

    DIR *d = opendir(LUMO_STORAGE_MOUNT_PATH);
    if (d != NULL) {
        struct dirent *e;
        while ((e = readdir(d)) != NULL) {
            ESP_LOGI(TAG, "  %s", e->d_name);
        }
        closedir(d);
    }
    return ESP_OK;
#else
    char dir_path[128];
    ensure_dir(s_root_dir);
    snprintf(dir_path, sizeof(dir_path), "%s/voices", s_root_dir);
    ensure_dir(dir_path);
    snprintf(dir_path, sizeof(dir_path), "%s/tmp", s_root_dir);
    ensure_dir(dir_path);
    s_mounted = true;
    return ESP_OK;
#endif
}

const lumo_storage_profile_t *lumo_storage_get_profile(void)
{
    return &s_active_profile;
}

esp_err_t lumo_storage_get_space(size_t *total_bytes, size_t *free_bytes)
{
#ifdef ESP_PLATFORM
    size_t total = 0, used = 0;
    esp_err_t err = esp_littlefs_info(LUMO_STORAGE_PARTITION_LABEL, &total, &used);
    if (err != ESP_OK) {
        return err;
    }
    if (total_bytes) *total_bytes = total;
    if (free_bytes) *free_bytes = (total >= used) ? (total - used) : 0;
    return ESP_OK;
#else
    if (total_bytes) *total_bytes = s_active_profile.partition_bytes;
    if (free_bytes) *free_bytes = s_active_profile.partition_bytes;
    return ESP_OK;
#endif
}

bool lumo_storage_voice_exists(lumo_voice_slot_t slot)
{
    char wav_path[128];
    struct stat st;
    if (!lumo_storage_voice_path(slot, wav_path, sizeof(wav_path))) {
        return false;
    }
    return stat(wav_path, &st) == 0 && st.st_size > 44;
}

bool lumo_storage_voice_read_sha(lumo_voice_slot_t slot, char out_sha[65])
{
    if (out_sha == NULL) {
        return false;
    }
    char sha_path[128];
    if (!lumo_storage_voice_sha_path(slot, sha_path, sizeof(sha_path))) {
        return false;
    }
    FILE *fp = fopen(sha_path, "rb");
    if (fp == NULL) {
        return false;
    }
    size_t n = fread(out_sha, 1, 64, fp);
    fclose(fp);
    if (n != 64) {
        out_sha[0] = '\0';
        return false;
    }
    for (int i = 0; i < 64; i++) {
        if (!isxdigit((unsigned char)out_sha[i])) {
            out_sha[0] = '\0';
            return false;
        }
        out_sha[i] = (char)tolower((unsigned char)out_sha[i]);
    }
    out_sha[64] = '\0';
    return true;
}

bool lumo_storage_voice_has_sha(lumo_voice_slot_t slot, const char *expected_sha_hex)
{
    char stored[65];
    if (expected_sha_hex == NULL || strlen(expected_sha_hex) != 64) {
        return false;
    }
    if (!lumo_storage_voice_exists(slot) || !lumo_storage_voice_read_sha(slot, stored)) {
        return false;
    }
    uint8_t diff = 0;
    for (int i = 0; i < 64; i++) {
        diff |= (uint8_t)(stored[i] ^ (char)tolower((unsigned char)expected_sha_hex[i]));
    }
    return diff == 0;
}

esp_err_t lumo_storage_voice_commit_tmp(lumo_voice_slot_t slot, const char *sha256_hex)
{
    if (sha256_hex == NULL || strlen(sha256_hex) != 64) {
        return ESP_ERR_INVALID_ARG;
    }
    char tmp_path[128], wav_path[128], sha_path[128], sha_tmp[136];
    if (!lumo_storage_voice_tmp_path(slot, tmp_path, sizeof(tmp_path)) ||
        !lumo_storage_voice_path(slot, wav_path, sizeof(wav_path)) ||
        !lumo_storage_voice_sha_path(slot, sha_path, sizeof(sha_path))) {
        return ESP_ERR_INVALID_ARG;
    }
    snprintf(sha_tmp, sizeof(sha_tmp), "%s.tmp", sha_path);

    char voices_dir[128];
    snprintf(voices_dir, sizeof(voices_dir), "%s/voices", s_root_dir);
    ensure_dir(voices_dir);

    if (rename(tmp_path, wav_path) != 0) {
#ifdef ESP_PLATFORM
        ESP_LOGE(TAG, "rename(%s -> %s) failed: errno=%d", tmp_path, wav_path, errno);
#endif
        return ESP_FAIL;
    }

    FILE *sfp = fopen(sha_tmp, "wb");
    if (sfp == NULL) {
        (void)remove(wav_path);
        return ESP_FAIL;
    }
    size_t wn = fwrite(sha256_hex, 1, 64, sfp);
    bool sha_synced = wn == 64 && fflush(sfp) == 0 && fsync(fileno(sfp)) == 0;
    if (fclose(sfp) != 0) sha_synced = false;
    if (!sha_synced || rename(sha_tmp, sha_path) != 0) {
        (void)remove(sha_tmp);
        (void)remove(wav_path);
        return ESP_FAIL;
    }
    return ESP_OK;
}

esp_err_t lumo_storage_voice_delete(lumo_voice_slot_t slot)
{
    char wav_path[128], sha_path[128];
    if (!lumo_storage_voice_path(slot, wav_path, sizeof(wav_path)) ||
        !lumo_storage_voice_sha_path(slot, sha_path, sizeof(sha_path))) {
        return ESP_ERR_INVALID_ARG;
    }
    (void)remove(wav_path);
    (void)remove(sha_path);
    return ESP_OK;
}
