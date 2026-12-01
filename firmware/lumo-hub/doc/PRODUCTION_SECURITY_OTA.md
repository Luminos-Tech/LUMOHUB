# LUMO Hub v2: Production Security, 4G & Signed OTA

> Cấu hình Hub được kiểm tra bằng host tests và ESP-IDF 5.4.3. Kết quả từng cấu hình build nằm trong nhật ký bàn giao. Chưa flash board thật, đốt eFuse hoặc đo pin, IP67 và độ chính xác té ngã.
> Các chỉ số IP67, pin 1-3 năm, khối lượng < 20 g, độ chính xác té ngã > 90% là **mục tiêu thiết kế**, cần dữ liệu đo thật.

## 3 mức build

| Mức | Lệnh | eFuse | Dùng cho |
| :-- | :-- | :-- | :-- |
| Dev 4MB | `idf.py build` | Không | Bench nhanh, HTTP/WS LAN được phép |
| Prod 16MB (bench) | `-DSDKCONFIG_DEFAULTS="sdkconfig.defaults;sdkconfig.defaults.prod16mb"` | Không | OTA + rollback, ép HTTPS/WSS, 4G, ADC pin, LED RMT |
| Prod Release | thêm `;sdkconfig.defaults.prod_security` | **Có, không đảo ngược** | Secure Boot v2 + Flash Encryption RELEASE |

`CONFIG_LUMO_PROD_STRICT_TLS=y` (có trong Prod): mọi `http://`/`ws://` bị từ chối; chỉ `https://`/`wss://` kèm Mozilla cert bundle (`esp_crt_bundle_attach`).

## Khóa ký (KHÔNG commit vào repo)

```bash
# Chạy ngoài repo, lưu offline/HSM
espsecure.py generate_signing_key --version 2 --scheme rsa3072 /secure/lumo_secure_boot_signing_key.pem
# Ký ảnh release (app + bootloader)
espsecure.py sign_data --version 2 --keyfile /secure/lumo_secure_boot_signing_key.pem \
  --output build/lumo-hub-signed.bin build/lumo-hub.bin
# Lấy digest để burn một lần
espsecure.py digest_sbv2_public_key --keyfile /secure/lumo_secure_boot_signing_key.pem --output digest.bin
```

Repo không chứa `.pem`/`.key`; `verify_protocol_parity.py` kiểm tra điều này. Dev build dùng khóa tạm của từng máy, không dùng chung với release.

## Checklist trước khi đốt eFuse (làm trên 1 board thử trước)
1. Build prod bench, xác nhận OTA + rollback chạy.
2. Với overlay Release, xác nhận bảng phân vùng có `nvs_key` với cờ `encrypted` và kiểm tra NVS đã mã hóa sau reboot.
3. Ghi `claim_pin`/`device_secret` qua provisioning, không hardcode.
4. Build release với `prod_security`, ký bằng khóa offline.
5. Chỉ sau đó mới bật Flash Encryption RELEASE + Secure Boot v2 (không quay lại được).

## Signed HTTPS OTA (`ota_0`/`ota_1`)
- Backend gửi WS `{"type":"ota_update","url":"https://...","version":"2.2.0","sha256":"<64 hex>"}`.
- Hub chỉ nhận khi: đang `IDLE` (không Grace/Báo động đỏ), URL `https://`, SHA-256 hợp lệ, version mới hơn (chống hạ cấp). Bản release được xem là mới hơn bản pre-release có cùng `major.minor.patch`.
- Sau boot ảnh mới (`PENDING_VERIFY`): trong 180 s phải có storage + HAL OK, BLE OK, và uplink + `/ws/lumo` ready -> `mark_app_valid`; thiếu storage/HAL -> rollback ngay; hết 180 s -> rollback.
- Chữ ký ảnh do Secure Boot v2 xác minh (`SECURE_SIGNED_ON_UPDATE`) ở mức Release.
- Backend hiện chưa có route phát `ota_update`; việc này thuộc phase backend sau.

## 4G LTE (A7670C / Air780E)
UART1 TX `GPIO18`, RX `GPIO19`, PWRKEY `GPIO20`, PPPoS. Wi-Fi mất >= 15 s -> bật LTE; heartbeat 120 s trên LTE (60 s trên Wi-Fi); Wi-Fi ổn định lại >= 10 s -> về Wi-Fi. Chưa kiểm thử với modem/SIM thật.

## Phần cứng Hub v2
`GPIO1` ADC pin 1S2P (cầu chia 100k/100k, trung vị 8 mẫu), `GPIO2` VBUS, `GPIO38` công tắc mic, `GPIO48` Halo + `GPIO47` đế LED WS2812B; khi `is_charging_ac == false` độ sáng bị giới hạn <= 40%. Đường cong xả là bảng tham chiếu Li-ion chung, chưa hiệu chuẩn theo cell thực tế.
