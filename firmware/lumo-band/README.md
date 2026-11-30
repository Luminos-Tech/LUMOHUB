# Lumo-Band Wearable Firmware (`v0.6.0-phase3.1-unified`)

Unified zero-button BLE wearable codebase (`MPU6050` 6-axis IMU) serving both:

- **`ESP32-C3` SuperMini Prototype (`LUMO-TEST-C3`, ESP-IDF 5.x):** NimBLE Just-Works Secure Connections BLE Bonding (`REPEAT_PAIRING` recovery), 10 Hz monotonic step counter, and raw IMU streaming to `lumo-hub` (`g_ai_slots[2]`).
- **`nRF52840` Target (`LUMO Band v2`, Zephyr / nRF Connect SDK in [`nrf52840/`](nrf52840/README.md)):** Shares `include/lumo_band_proto.h` & `src/lumo_band_proto.c` (`0x02` 12B / `0x03` 20B wire packets, UUIDs `12345678-...f0/f1`, 3-phase fall FSM `lumo_band_fall_fsm_t`, and reference CR2450 LUT `lumo_band_cr2450_mv_to_pct()`).

> **Honest Prototype / Design Target Disclaimer:** IP67 enclosure, `< 20g` mass, `1-3 year` CR2450 battery life, and `> 90%` fall-detection accuracy are **design targets** that require real pilot hardware fabrication and field validation. Do not present them as measured or certified results.

## Wiring (`MPU6050` via I2C on ESP32-C3)

- `SDA`: `GPIO 3`
- `SCL`: `GPIO 4`
- `Address`: `0x68` (`WHO_AM_I = 0x68`, `±8g` accel, `±250 dps` gyro @ `10 Hz`)

## Build and flash

### ESP32-C3 (`LUMO-TEST-C3`)

Open the `Lumo Band C3 ESP-IDF` terminal:

```powershell
idf.py set-target esp32c3
idf.py build
idf.py -p COMx flash monitor
```

### nRF52840 (`LUMO Band v2` Zephyr / NCS target)

See [`nrf52840/README.md`](nrf52840/README.md) (`west build -b xiao_ble firmware/lumo-band/nrf52840` or `nrf52840dk_nrf52840` after confirming board `app.overlay` pins). Not yet compiled or tested on physical nRF52840 hardware.

## BLE contract

- Service: `12345678-1234-5678-1234-56789abcdef0`
- Characteristic: `12345678-1234-5678-1234-56789abcdef1`
- Properties: READ and NOTIFY
- Packet **`0x02` (12 bytes @ 1 Hz / immediate on fall)**: `version=0x02`, `state`, `mag_x100`, `peak1s_x100`, `hr` (`0` on MPU-only prototype), monotonic 10 Hz IMU `steps`, `battery` (`100` on USB `ESP32-C3`, CR2450 LUT `0..100` on `nRF52840`), `reserved0/1=0x00`
- Packet **`0x03` (20 bytes @ 0.5 Hz idle, boosted to deterministic `10 Hz` for 5s on `|a| >= 2.5g` or `< 0.65g` free-fall)**: `version=0x03`, `state`, `sequence`, `sensor_age_ms`, raw `ax/ay/az`, raw `gx/gy/gz`, `magnitude_x100`
- Security: Just-Works Secure Connections BLE Bonding (`NVS_PERSIST=y` on ESP32-C3; Zephyr Settings bonding on nRF52840; logs `QR payload: LUMOBAND:<MAC>` at boot for Hub QR whitelist pairing)
