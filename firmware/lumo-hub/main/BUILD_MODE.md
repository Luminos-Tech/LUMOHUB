# Build mode

Mặc định đang ở **`full`** (runtime v2.1 chuẩn). Có 4 chế độ trong `main/CMakeLists.txt`:

```cmake
set(MODE "full" CACHE STRING "Build mode: full | button_test | debug_wifi_only | audio_test")
```

Khi cần chuyển chế độ, chỉnh biến `MODE` hoặc truyền `-DMODE=...` rồi chạy:

```bash
cd firmware/lumo-hub
idf.py fullclean    # xóa cache cũ
idf.py build flash monitor
```

---

## Bốn chế độ build

| MODE | File main | Hành vi |
|------|-----------|---------|
| `full` | `Lumo-LuminosTech.c` + `lumo_runtime.c` | Toàn bộ stack v2.1 (Wi-Fi/BLE Sec1/4G failover, TinyML, LittleFS, OTA, HMAC/WS v2; không có OLED). |
| `button_test` | `button_test_main.c` | Tắt Wi-Fi/BLE/mic/audio/HTTP. Chỉ đọc GPIO42 + in log gesture Spec §2.3. |
| `debug_wifi_only` | `debug_wifi_only.c` | Chỉ NVS + Wi-Fi STA/Captive Portal để kiểm tra kết nối Wi-Fi. |
| `audio_test` | `audio_test_main.c` | Test phát lặp `checkLife.wav` từ LittleFS qua I2S loa. |
