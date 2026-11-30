# LUMO Hub v2.1 Firmware (`ESP32-S3`)

> Firmware Zero-UI cho trạm trung tâm **LUMO Hub v2** chạy trên ESP32-S3 với ESP-IDF v5.x, sử dụng **LittleFS** thống nhất, bảng cử chỉ nút **`GPIO42`** (Spec §2.3), 2 slot TinyML IMU tách biệt **`g_ai_slots[2]`**, NimBLE tối đa 3 kết nối (`CONFIG_BT_NIMBLE_MAX_CONNECTIONS=3`), và xác thực **`HMAC-SHA256`** `/api/v2` + `/ws/lumo`.
>
> **Lưu ý phần cứng:** Module màn hình OLED đã được **gỡ bỏ hoàn toàn** từ phiên bản `v0.5.1-test-no-oled`. Phần cứng Hub chỉ gồm nút nhấn `GPIO42`, công tắc tắt mic cơ `GPIO38`, loa I2S (`GPIO 4/5/6`), micro I2S (`GPIO 15/16/17`), và LED Halo/đáy (`GPIO48`/`GPIO47`).

## Hai Profile Phân vùng Flash (`LittleFS`)

1. **Profile A — Dev Board 4MB (mặc định `sdkconfig.defaults` + `partitions.csv`):**
   - Partition `storage` (`littlefs`, `0x270000` ≈ 2.4 MB).
   - Giới hạn lời nhắn gia đình: **`pcm_16k`**, tối đa **`15s`/ô** (4 ô `greeting`, `health`, `checkin`, `medicine`).
2. **Profile B — Production 16MB N16R8 (`sdkconfig.defaults.prod16mb` + `partitions_16mb_ota.csv`):**
   - Partition `storage` (`littlefs`, `0x9E0000` ≈ 9.8 MB), kèm `ota_0`/`ota_1` + `nvs_key`.
   - Giới hạn lời nhắn gia đình: **`pcm_24k`**, tối đa **`30s`/ô** (4 ô đầy đủ).

## Bảng Cử Chỉ Nút `GPIO42` (Spec §2.3)

| Trạng thái | Thao tác `GPIO42` | Hành vi |
| :--- | :--- | :--- |
| Đang Grace Period | Bấm `>= 50ms` | Hủy báo động tại chỗ + gửi `checkin_event` (`hub_button`) |
| Đang hú còi Đỏ | Nhấn giữ `>= 2s` | Tắt còi tại chỗ (`local_ack`), giữ sự cố mở trên App |
| Bình thường (Idle) | Bấm ngắn `50–600ms` | Điểm danh + phát lời chào (nếu lần đầu trong ngày & ngoài Quiet Hours) |
| Bình thường (Idle) | Nhấn giữ `700ms–4.5s` | Thu âm I2S → `POST /api/v2/lumo/audio` (tôn trọng công tắc gạt mic `GPIO38`) |
| Bình thường (Idle) | Nhấn giữ `>= 5s` | Kích hoạt ngay **`sos_button`** (bỏ qua Grace Period & Quiet Hours) |
| Khi còn slot trống | Bấm nhanh 3 lần (`<= 1.5s`) | Mở Band Pair Mode trong `60s` (`RSSI > -55 dBm`) |

## Lệnh Build ESP-IDF

```bash
cd firmware/lumo-hub
idf.py set-target esp32s3

# Profile A — Dev 4MB (mặc định)
idf.py build

# Profile B — Prod 16MB N16R8
idf.py -DSDKCONFIG_DEFAULTS="sdkconfig.defaults;sdkconfig.defaults.prod16mb" build
```

Cấu hình URL backend LAN/TLS, `serial_code`, `claim_pin` (PoP cho BLE Provisioning Security 1 `Curve25519`), BLE Bonding, và pin mở rộng qua `idf.py menuconfig` → **LUMO Hub v2 Configuration**. Khi chưa có Wi-Fi hợp lệ và có `claim_pin`, Hub mở **BLE Provisioning Sec1 (`PROV_LUMO_XXXX`)** trước rồi tự fallback sang AP `LUMO-SETUP-XXXX` (Captive Portal `http://192.168.4.1`) khi timeout hoặc giữ `GPIO42 >= 2s`.

## Production (Phase 3.1)

Xem [doc/PRODUCTION_SECURITY_OTA.md](doc/PRODUCTION_SECURITY_OTA.md): Prod 16MB (OTA rollback, NVS encryption, ép HTTPS/WSS, 4G LTE GPIO18/19/20, ADC pin GPIO1, VBUS GPIO2, LED RMT) và overlay Release (Secure Boot v2 + Flash Encryption, khóa ký để ngoài repo). Mọi chỉ số IP67/pin/độ chính xác té ngã là mục tiêu thiết kế, chưa đo.
