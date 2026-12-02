# LUMO Hub v2.1.4 — Hướng Dẫn Kết Nối Phần Cứng ESP32, Backend & Web/Mobile App (Tiếng Việt & English)

> **Lưu ý trung thực về hiện trạng nguyên mẫu (Prototype Honesty Notice):**
> - **Zero-UI (không có màn hình OLED):** Toàn bộ module OLED đã được gỡ bỏ vĩnh viễn từ `v0.5.1-test-no-oled` (không còn `main/oled/`). Hub giao tiếp qua nút bấm `GPIO42`, loa I2S, mic I2S, công tắc tắt mic `GPIO38` và vòng LED WS2812B.
> - **Trạng thái kiểm định:** Firmware ESP32-S3 (`lumo-hub`), ESP32-C3 (`lumo-band`) và Zephyr nRF52840 đã vượt qua build công cụ (ESP-IDF 5.4.3 / Zephyr 3.7) và 100% kiểm tra parity giao thức trên host, nhưng **chưa hoàn tất nghiệm thu thực địa trên bo mạch vật lý** (BLE đồng thời WS, timeout audio thực tế, LTE/SIM thật, đo pin CR2450 / IP67 / độ chính xác té ngã thực địa).
> - **AI giọng nói bên thứ ba:** Route `/api/v2/lumo/audio` hiện gọi nhà cung cấp ngoài (Groq / Gemini / TTS theo `.env`), không phải mô hình tự host hoàn toàn.
> - **Tuyệt đối không lưu khóa thật vào Git:** Không đặt `SECRET_HEX` hay `CLAIM_PIN` thật trong repo, file config, hay commit. Mọi ví dụ dưới đây dùng placeholder.

---

## Mục Lục Nhanh / Quick Navigation
- **Phần A — Tiếng Việt:**
  1. [A1. Kiến trúc kết nối tổng thể v2.1.4](#a1-kiến-trúc-kết-nối-tổng-thể-v214)
  2. [A2. Chuẩn bị mã nguồn & Sơ đồ chân GPIO](#a2-chuẩn-bị-mã-nguồn--sơ-đồ-chân-gpio)
  3. [A3. Hai phương án trỏ Backend cho ESP32 (T420 Internet hoặc LAN local)](#a3-hai-phương-án-trỏ-backend-cho-esp32-t420-internet-hoặc-lan-local)
  4. [A4. Cấp Hub trong Backend & Nạp tham số vào Firmware](#a4-cấp-hub-trong-backend--nạp-tham-số-vào-firmware)
  5. [A5. Build, Flash & Thiết lập Wi-Fi lần đầu (BLE Sec1 / SoftAP)](#a5-build-flash--thiết-lập-wi-fi-lần-đầu-ble-sec1--softap)
  6. [A6. Ghép Hub + Band với Web/Mobile App & Kiểm thử bàn test](#a6-ghép-hub--band-với-webmobile-app--kiểm-thử-bàn-test)
  7. [A7. Nguyên lý Frontend BFF / Mobile / Backend & Lỗi thường gặp](#a7-nguyên-lý-frontend-bff--mobile--backend--lỗi-thường-gặp)
- **Part B — English Handoff Summary:**
  1. [B1. Architecture & Device Endpoints](#b1-architecture--device-endpoints)
  2. [B2. Quick Bench Setup on `release/v2.1`](#b2-quick-bench-setup-on-releasev21)
  3. [B3. Pairing Flow & Troubleshooting](#b3-pairing-flow--troubleshooting)

---

# Phần A — Hướng Dẫn Bàn Giao & Kết Nối (Tiếng Việt)

## A1. Kiến trúc kết nối tổng thể v2.1.4

Hệ thống tách biệt **mặt phẳng thiết bị (Device Plane)** xác thực bằng **HMAC-SHA256** với **mặt phẳng người nhà (Family Plane)** xác thực bằng **JWT + Cookie `HttpOnly` (Web BFF) / `SecureStore` Bearer (Mobile)**.

```mermaid
flowchart LR
    Band["LUMO Band (ESP32-C3 / nRF52840 + MPU6050)"] -->|"BLE 5.0 GATT Notify (0x02 / 0x03)"| Hub["LUMO Hub (ESP32-S3, FW v2.1)"]
    Hub -->|"HTTPS REST + WSS /ws/lumo (HMAC-SHA256)"| Edge["Cloudflare Tunnel / Caddy (api.luminostech.pro.vn -> :8000)"]
    Edge -->|"Allowlist /ws/lumo, /api/v2/lumo/*, /device/*, /time, /checkins"| API["FastAPI Backend v2.1.4 (:8000)"]
    Browser["Web App (app.luminostech.pro.vn)"] -->|"HTTPS + Cookie HttpOnly"| BFF["Next.js 15 BFF (:3000)"]
    BFF -->|"INTERNAL_API_URL + X-Internal-Proxy-Token"| API
    Mobile["Mobile App (Expo SecureStore)"] -->|"Bearer JWT + WSS /ws/family"| Edge
    API <--> PG[("PostgreSQL 16 (lumo_app DML / lumo_migrator DDL)")]
    API <--> Redis[("Redis 7 (Nonce Anti-Replay + WS Ticket + Pub/Sub + TTS Jobs)")]
```

### Luồng xác thực thiết bị HMAC-SHA256 (Bắt buộc trên v2.1)
Mọi HTTP request và handshake `GET /ws/lumo` từ ESP32-S3 gửi lên Backend phải mang đủ 4 header:
- `X-Device-Serial`: mã serial của Hub (ví dụ `LH2-BENCH001`).
- `X-Timestamp`: Unix epoch (giây UTC) — lấy từ `GET /api/v2/time` hoặc SNTP, độ lệch cho phép `±60s`.
- `X-Nonce`: chuỗi ngẫu nhiên duy nhất (`[A-Za-z0-9_-]{16,64}`), lưu trên Redis chống replay trong `120s`.
- `X-Signature`: HMAC-SHA256 (64 ký tự hex thường) ký trên chuỗi chuẩn hóa:
  ```text
  METHOD + "\n" + PATH + "\n" + TIMESTAMP + "\n" + NONCE + "\n" + SHA256_HEX(RAW_BODY)
  ```

---

## A2. Chuẩn bị mã nguồn & Sơ đồ chân GPIO

### 1. Clone đúng nhánh phát hành
```bash
git clone -b release/v2.1 https://github.com/Luminos-Tech/LUMOHUB.git
cd LUMOHUB
```
- Yêu cầu toolchain: **ESP-IDF v5.4.3** (đã kiểm chứng build cho `esp32s3` và `esp32c3`).

### 2. Sơ đồ chân GPIO chính xác trên `release/v2.1`

#### LUMO Hub (`firmware/lumo-hub` — ESP32-S3)
| Thành phần | Chân GPIO | Ghi chú trong source |
| :--- | :--- | :--- |
| **Nút vật lý đa năng** | `GPIO 42` | Active-LOW, đọc cử chỉ Spec §2.3 & giữ `>= 2s` vào SoftAP fallback |
| **Loa I2S (MAX98357A)** | `GPIO 5` (BCLK), `GPIO 4` (LRCK/WS), `GPIO 6` (DATA/DOUT) | Khai báo tại `main/lumo_runtime.c` (`AUDIO_*_GPIO`) |
| **Micro I2S (INMP441)** | `GPIO 15` (BCLK), `GPIO 16` (WS), `GPIO 17` (DATA) | Khai báo tại `main/lumo_runtime.c` (`MIC_*_GPIO`) |
| **Công tắc tắt mic phần cứng** | `GPIO 38` | `CONFIG_LUMO_MIC_MUTE_GPIO=38`, active LOW mặc định |
| **LED Halo / Đáy (WS2812B RMT)** | `GPIO 48` (Halo 12 LED), `GPIO 47` (Base 16 LED) | Bật qua `CONFIG_LUMO_LED_RMT_ENABLED` |
| **Đo pin 1S2P & VBUS 5V AC** | `GPIO 1` (ADC1), `GPIO 2` (VBUS) | Bật qua `CONFIG_LUMO_POWER_SENSE_ENABLED` |
| **Module 4G LTE (A7670C/Air780E)** | `GPIO 18` (TX), `GPIO 19` (RX), `GPIO 20` (PWRKEY) | Bật qua `CONFIG_LUMO_LTE_ENABLED`, PPPoS |

#### LUMO Band (`firmware/lumo-band` — ESP32-C3 SuperMini)
| Thành phần | Chân GPIO | Ghi chú |
| :--- | :--- | :--- |
| **MPU6050 I2C** | `GPIO 3` (SDA), `GPIO 4` (SCL) | `0x68`, 400 kHz, đọc 10 Hz (`firmware/lumo-band/src/mpu6050.c`) |
| **BLE GATT (`LUMO-TEST-C3`)** | NimBLE Just-Works SC Bonding | Service `12345678-1234-5678-1234-56789abcdef0`, Char `...f1` (`READ_ENC \| NOTIFY`), in QR `LUMOBAND:<MAC>` ra USB Serial khi boot |

---

## A3. Hai phương án trỏ Backend cho ESP32 (T420 Internet hoặc LAN local)

> **Cảnh báo quan trọng:** Không trỏ ESP32 vào `https://app.luminostech.pro.vn` vì cổng Web BFF chủ động chặn `403` các route `/api/v2/lumo/*` và `/api/v2/device/*`.

### Phương án A — Nối thẳng Server T420 (`https://api.luminostech.pro.vn`) *(Khuyên dùng khi Kiệt test từ xa)*
1. Trên Cloudflare DNS của domain `luminostech.pro.vn`: thêm bản ghi **`CNAME` `api` → `9625bfa3-a26a-43ae-9ab4-f2b97390699f.cfargotunnel.com`** (Proxied / mây cam).
2. Trên T420: áp dụng `/home/luminos/LUMOHUB/cloudflared-config.v2.1.4.yml` (đã mở allowlist `https://api.luminostech.pro.vn` cho `/health`, `/ws/lumo`, `/ws/family`, và `/api/v2/*`; chặn `/api/v1/*` bằng `404`; giữ nguyên `:5000` cho landing/store và `:3000` cho Web App):
   ```bash
   sudo cp /home/luminos/LUMOHUB/cloudflared-config.v2.1.4.yml /etc/cloudflared/config.yml
   sudo systemctl restart cloudflared
   ```
3. Kiểm tra từ máy ngoài: `curl -fsS https://api.luminostech.pro.vn/health` trả `{"status":"ok","service":"LumoHub API","version":"2.1.4"}`.
4. Trong `idf.py menuconfig`, đặt `CONFIG_LUMO_BACKEND_BASE_URL="https://api.luminostech.pro.vn"`.

### Phương án B — Chạy Backend local trong Wi-Fi LAN máy Kiệt
1. Tạo `backend/.env` hoặc truyền env đủ secret theo `backend/.env.example`, giữ `APP_ENV=development` để cho phép HTTP/WS LAN.
2. Mở port `8000:8000` (mặc định `docker-compose.yml` bind `127.0.0.1:8000:8000` để an toàn):
   ```yaml
   # docker-compose.override.yml (chỉ dùng nội bộ LAN dev, không commit)
   services:
     backend:
       ports: !override
         - "8000:8000"
   ```
   Khởi chạy và migrate DB:
   ```bash
   docker compose up -d --build
   docker compose exec backend alembic upgrade head
   ```
3. Kiểm tra bằng PC/điện thoại cùng Wi-Fi truy cập `http://<IP_LAN_PC>:8000/health` (đảm bảo Windows Firewall mở Inbound TCP `8000` trên Private network).
4. Trong `idf.py menuconfig`, đặt `CONFIG_LUMO_BACKEND_BASE_URL="http://<IP_LAN_PC>:8000"`.

---

## A4. Cấp Hub trong Backend & Nạp tham số vào Firmware

Nếu tự tạo thêm Hub mới trong DB (server T420 hoặc DB local), chạy bên trong container `backend`:
```python
import secrets
from app.core.security_v2 import hash_password
from app.crud.v2.device import provision_hub
from app.db.session import SessionLocal

serial = "LH2-DEV00001"
secret = secrets.token_bytes(32)
claim_pin = "7X9P2M4Q"  # 8 ký tự in hoa/số [A-Z0-9]{8}

with SessionLocal() as db:
    provision_hub(db, serial_code=serial, secret=secret, claim_pin_hash=hash_password(claim_pin))
    db.commit()

print("SERIAL=", serial)
print("CLAIM_PIN=", claim_pin)
print("SECRET_HEX=", secret.hex())
```

Trong thư mục `firmware/lumo-hub`, chạy `idf.py menuconfig` → **LUMO Hub v2 Configuration**:
- `CONFIG_LUMO_BACKEND_BASE_URL`: `"https://api.luminostech.pro.vn"` *(hoặc `"http://<IP_LAN>:8000"` nếu chạy LAN)*
- `CONFIG_LUMO_DEVICE_SERIAL`: `"<SERIAL>"` *(khớp chính xác DB)*
- `CONFIG_LUMO_DEVICE_SECRET_HEX`: `"<64_HEX_SECRET>"` *(chế độ bench dev khi chưa đốt NVS encrypted `lumo_sec`)*
- `CONFIG_LUMO_CLAIM_PIN`: `"<8_CHAR_CLAIM_PIN>"`
- Tùy chọn bàn test:
  - Bật `CONFIG_LUMO_BLE_DEV_AUTO_CONNECT=y` nếu muốn Hub tự bắt `LUMO-TEST-C3` khi whitelist Band chưa gắn trên App (tắt trên production).
  - Bật `CONFIG_LUMO_LED_RMT_ENABLED` / `CONFIG_LUMO_POWER_SENSE_ENABLED` / `CONFIG_LUMO_LTE_ENABLED` đúng theo ngoại vi đang hàn trên mạch.

> **Lưu ý NVS:** Khi nạp firmware mới lên mạch từng flash trước đó, nếu thông số NVS namespace `lumo_cfg` vẫn còn URL/serial cũ, hãy chạy `idf.py -p COMx erase-flash` trước khi nạp lại.

---

## A5. Build, Flash & Thiết lập Wi-Fi lần đầu (BLE Sec1 / SoftAP)

### 1. LUMO Hub (`firmware/lumo-hub`)
```powershell
cd firmware\lumo-hub
idf.py set-target esp32s3

# Profile A — Board Dev 4 MB (mặc định; lời nhắn pcm_16k <= 15s/ô)
idf.py build
idf.py -p COMx flash monitor

# Profile B — Board Prod 16 MB N16R8 (PSRAM + dual OTA; lời nhắn pcm_24k <= 30s/ô)
idf.py -DSDKCONFIG_DEFAULTS="sdkconfig.defaults;sdkconfig.defaults.prod16mb" build
idf.py -p COMx flash monitor
```

### 2. LUMO Band (`firmware/lumo-band`)
```powershell
cd firmware\lumo-band
idf.py set-target esp32c3
idf.py build
idf.py -p COMy flash monitor
```
Ghi lại dòng log `QR payload: LUMOBAND:<AA:BB:CC:DD:EE:FF>` trên serial của Band để ghép đôi.

### 3. Nạp Wi-Fi cho Hub
Khi chưa có Wi-Fi hợp lệ trong `lumo_cfg`, Hub chạy theo 2 lớp:
1. **BLE Provisioning Security 1 (ưu tiên khi có `claim_pin`, timeout 180s):** Phát quảng bá BLE tên `PROV_LUMO_XXXX` với Proof-of-Possession (PoP) chính là `CLAIM_PIN`.
2. **SoftAP Captive Portal dự phòng:** Giữ nút `GPIO42 >= 2 giây` (hoặc chờ BLE timeout) → Hub phát Wi-Fi `LUMO-SETUP-XXXX` (mật khẩu bằng `CLAIM_PIN` khi có cấu hình) → truy cập `http://192.168.4.1` chọn SSID nhà và lưu mật khẩu.

Khi nối mạng thành công, monitor của Hub sẽ đồng bộ thời gian (`GET /api/v2/time` / SNTP) và mở `WSS /ws/lumo`, nhận `ready` → gửi `hello` → nhận `sync_config`.

---

## A6. Ghép Hub + Band với Web/Mobile App & Kiểm thử bàn test

1. **Đăng nhập Web App (`https://app.luminostech.pro.vn`) hoặc Mobile App:** tạo tài khoản / chọn Hộ gia đình trên `/binh-an` (hoặc Phòng trong `/orgs` nếu test B2B).
2. **Ghép Hub (`/quet-ma`):** chọn tab **Nhập mã thủ công** (hoặc quét QR `LUMOHUB:<SERIAL>:<CLAIM_PIN>`), nhập đúng `<SERIAL>` và `<CLAIM_PIN>`. Sau khi claim, Backend đẩy tức thì `sync_config` + `sync_voices` xuống Hub đang nối `/ws/lumo`, còn UI chuyển badge Hub thành **Trực tuyến**.
3. **Ghép Band (`/thiet-bi` hoặc bấm nhanh `GPIO42` 3 lần):**
   - Cách 1: mở `/thiet-bi` → Thêm thiết bị đeo → nhập MAC/quét QR `LUMOBAND:<MAC>` vào Khe 1 hoặc Khe 2.
   - Cách 2: bấm nút `GPIO42` trên Hub **3 lần liên tiếp trong `<= 1.5s`** → Hub vào Pair Mode `60s`, bắt Band ở gần (`RSSI > -55 dBm`) và bắn event `band.discovered` lên App cho chủ hộ bấm ghép nhanh 1 chạm.
4. **4 bài kiểm thử chức năng cốt lõi trên bo mạch:**
   - **Điểm danh nhanh:** Bấm ngắn `GPIO42` (`50–600ms`) → Hub gửi `checkin_event` → màn hình `/binh-an` cập nhật trạng thái an tâm hôm nay.
   - **Lời nhắn thoại & Loa:** Ghi âm 1 lời nhắn từ Web (`/loi-nhan`) → Hub tự tải WAV kiểm tra SHA-256 (`GET /api/v2/device/voice-messages/{id}/audio`) và xác nhận `voice_sync_ack` → thử bấm **Nói qua Hub** (`speak-now`) hoặc điểm danh phát lại.
   - **Hỏi đáp AI (`GPIO42` giữ `700ms–4.5s`):** Kiểm tra thu mic I2S gửi `POST /api/v2/lumo/audio` và phát WAV phản hồi ra loa (chú ý công tắc `GPIO38` đang bật mic).
   - **Cảnh báo khẩn & Té ngã:** Giữ `GPIO42 >= 5s` (`sos_button`) hoặc kích hoạt rung mạnh + bất động trên MPU6050 → kiểm tra chuyển màn hình khẩn trên Web/Mobile và giữ nút `GPIO42 >= 2s` để tắt còi tại chỗ (`local_ack`).

### Giả lập Hub nhanh không cần mạch thật (`scripts/sim_hub_ws.py`)
```powershell
python scripts/sim_hub_ws.py --base-url http://127.0.0.1:8000 --serial LH2-DEV00001 --secret-hex <64_HEX_SECRET>
```
*(Ghi chú: `sim_hub_ws.py` chỉ cho phép chạy tới `localhost` / IP LAN private để tránh thử nghiệm nhầm lên production).*

---

## A7. Nguyên lý Frontend BFF / Mobile / Backend & Lỗi thường gặp

- **Next.js 15 Web App (`apps/family-web`):** Browser chỉ gọi same-origin `/api/v2/*` tới Route Handler BFF (`src/app/api/v2/[...path]/route.ts`). BFF giữ cookie `HttpOnly` + `SameSite=Strict`, kiểm tra `Origin`/`ALLOWED_ORIGINS` chống CSRF, chèn `X-Internal-Proxy-Token` rồi forward sang `INTERNAL_API_URL` (`http://backend:8000`). WebSocket trình duyệt nối qua `/ws/family` sau khi xin `ws_ticket` 30s (`POST /api/v2/auth/ws-ticket`) và gửi ticket qua frame đầu `{"type":"auth","ticket":"..."}` (không đưa token lên URL).
- **Mobile App (`apps/family-mobile`):** Lưu Access/Refresh token trong `expo-secure-store` (có sentinel phát hiện iOS Keychain sót sau khi xóa app), gọi thẳng `api.luminostech.pro.vn` (hoặc LAN API) với single-flight refresh. Hỗ trợ BLE Provisioning qua native bridge khi build Dev Client / EAS, hoặc hướng dẫn chuyển SoftAP khi chạy Expo Go.
- **Xử lý lỗi thường gặp khi test phần cứng:**
  - `401 HUB_AUTH_FAILED` (replay / timestamp skew): kiểm tra `GET /api/v2/time`, `SERIAL`, `SECRET_HEX` và xóa NVS cũ nếu từng nạp thông số khác.
  - `403` từ BFF Web: do cấu hình nhầm URL Web `app.luminostech.pro.vn` thay vì `api.luminostech.pro.vn` hoặc LAN `:8000`.
  - Band không ghép được: kiểm tra Band đã in `QR payload: LUMOBAND:...`, `CONFIG_BT_NIMBLE_MAX_CONNECTIONS=3` trên Hub, hoặc xóa bond BLE cũ bằng `erase-flash` cả 2 board khi đổi cặp thiết bị.

---

# Part B — English Handoff Summary

## B1. Architecture & Device Endpoints
- **Device Plane (`/api/v2/lumo/*`, `/api/v2/device/*`, `/api/v2/checkins`, `/api/v2/time`, `/ws/lumo`):** Authenticated with per-device **HMAC-SHA256** headers (`X-Device-Serial`, `X-Timestamp`, `X-Nonce`, `X-Signature`), Redis anti-replay nonces (`120s`), and LittleFS/AES-256-GCM encrypted family voice delivery (`pcm_16k` for 4 MB Hub, `pcm_24k` for 16 MB Hub).
- **Family Plane (`/ws/family` + Next.js 15 BFF / Expo Mobile):** Browser uses `HttpOnly` `SameSite=Strict` cookies via same-origin `/api/v2/[...path]`; Mobile uses `expo-secure-store` Bearer tokens + single-flight refresh (with multi-tab `REFRESH_GRACE_SECONDS=5` on backend). Both subscribe to real-time updates via `ws-ticket` (`30s`, sent inside the first WebSocket frame).

## B2. Quick Bench Setup on `release/v2.1`
1. Clone `git clone -b release/v2.1 https://github.com/Luminos-Tech/LUMOHUB.git` and install **ESP-IDF v5.4.3**.
2. Point ESP32 either to `https://api.luminostech.pro.vn` (once Cloudflare DNS CNAME + `/etc/cloudflared/config.yml` from `/home/luminos/LUMOHUB/cloudflared-config.v2.1.4.yml` are active) or to a LAN Docker backend (`APP_ENV=development`, port `8000` exposed).
3. Configure `firmware/lumo-hub` via `idf.py menuconfig` (`LUMO_BACKEND_BASE_URL`, `LUMO_DEVICE_SERIAL`, `LUMO_DEVICE_SECRET_HEX`, `LUMO_CLAIM_PIN`), then build/flash `esp32s3` (4 MB default or `sdkconfig.defaults.prod16mb`) and `esp32c3` (`firmware/lumo-band`). Keep real device secrets out of Git.

## B3. Pairing Flow & Troubleshooting
- Provision Wi-Fi via **BLE Sec1** (`PROV_LUMO_XXXX`, PoP = 8-char `claim_pin`) or hold `GPIO42 >= 2s` for SoftAP (`LUMO-SETUP-XXXX` at `http://192.168.4.1`).
- Claim the Hub in the Web/Mobile UI (`/quet-ma`), verify online telemetry + `sync_config`, then pair `lumo-band` via QR (`LUMOBAND:<MAC>`) or triple-press `GPIO42` (`<= 1.5s`, `RSSI > -55 dBm`).
- Physical hardware items still requiring bench measurement: simultaneous NimBLE + `/ws/lumo` stability, real I2S mic/speaker timeouts, initial BLE/SoftAP round-trip, and optional A7670C LTE PPPoS failover.
