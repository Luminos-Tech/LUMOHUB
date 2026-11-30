# Cẩm Nang Vận Hành Pilot LUMO Hub v2.1 (Đợt Thử Nghiệm 20–30 Thiết Bị)

## 1. Giới Hạn Nguyên Mẫu & Nguyên Tắc Trung Thực (Bắt Buộc Trước Khi Triển Khai)

- Tài liệu này áp dụng cho đợt thử nghiệm có kiểm soát **20–30 bộ thiết bị Pilot**. Đây vẫn là **nguyên mẫu nghiên cứu – công nghệ hỗ trợ**, chưa phải thiết bị y khoa được cấp phép và chưa phải dịch vụ cấp cứu chuyên nghiệp.
- **Tuyên bố bị cấm trên giao diện, truyền thông và tài liệu vận hành:** nghiêm cấm khẳng định *"bảo vệ cả ngày lẫn đêm"*, *"an toàn tuyệt đối"*, *"cứu hộ tức thời"*, *"chẩn đoán bệnh lý"* hay *"100% dữ liệu thoại không đi qua bên thứ ba"* (giai đoạn pilot dưới 300 thiết bị vẫn dùng Hybrid Cloud AI để suy luận giọng nói).
- **Chỉ số mục tiêu cần đo trong tối thiểu 3 tháng pilot trước khi công bố:**
  - Tỉ lệ phát hiện / báo nhầm té ngã thực địa (mục tiêu thiết kế `> 90%`, chưa coi là đã đạt trước khi có số liệu 3 tháng).
  - Tuổi thọ pin thực tế của vòng đeo (mục tiêu `1–3 năm` với pin cúc áo CR2450), mức hao pin `1S2P 18650` trên Hub và khả năng chống bụi/nước `IP67` cùng khối lượng `< 20 g`.
  - Độ trễ từ lúc Hub gửi `safety_event` qua Wi-Fi/4G tới lúc Push (`FCM`/`APNs`/`Expo`) và WebSocket `/ws/family` chạm điện thoại người chăm sóc.

---

## 2. Kiến Trúc Production & Đường Truyền (`docker-compose.prod.yml`)

- **Phân tách mạng (`internal_net` vs `edge_net`):**
  - `postgres` (`postgres:16-alpine`) và `redis` (`redis:7-alpine`, bật `--requirepass`) nằm **duy nhất** trong `internal_net` (`internal: true`), không mở bất kỳ cổng nào ra host.
  - `backend` (FastAPI `UVICORN_WORKERS >= 2`) và `family-web` (Next.js 14 BFF) chỉ lắng nghe trên loopback `127.0.0.1:8000` và `127.0.0.1:3000`.
- **Reverse Proxy TLS 1.3 / WSS (Nginx/Caddy trên máy chủ):**
  - Chấm dứt HTTPS (`TLS 1.2/1.3`) và `WSS` công khai, chuyển tiếp `/` -> `http://127.0.0.1:3000` và `/ws/` + `/api/v2/` (cho thiết bị & app mobile) -> `http://127.0.0.1:8000`.
  - Truyền header `Host`, `X-Forwarded-Proto: https`, `X-Forwarded-Host` tin cậy (`TRUST_PROXY="true"` trong `family-web`).
- **Bảo vệ Container & Phân quyền Runtime:**
  - `redis`, `backend`, `family-web` chạy `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges:true`, chỉ ghi tạm vào `/tmp` (`tmpfs noexec,nosuid`) và `/data/voices` (`voice_data_prod` cho `.enc`).
  - `backend` chạy dưới role **`lumo_app`** (chỉ DML `SELECT/INSERT/UPDATE/DELETE`, tuyệt đối **không** giữ `MIGRATOR_DATABASE_URL`, `DEV_CREATE_ALL=false`, `V2_STRICT_SECRETS=true`).

---

## 3. Kiểm Tra Tiền Chuyến Bay (`Preflight`) & Nâng Cấp Schema

1. Tạo tệp `.env.prod` (chứa ngoài repo, quyền `chmod 600`) với các bí mật tách biệt:
   - `MASTER_VOICE_ENC_KEY` != `MASTER_DEVICE_SECRET_KEY` (mỗi khóa đúng 32 byte ngẫu nhiên base64/hex).
   - `SECRET_KEY`, `INTERNAL_PROXY_TOKEN` (`>= 32` ký tự, khớp giữa `backend` và `family-web`), `REDIS_PASSWORD` (`>= 16` ký tự).
   - 3 mật khẩu PostgreSQL tách biệt: `POSTGRES_ADMIN_PASSWORD`, `LUMO_MIGRATOR_PASSWORD`, `LUMO_APP_PASSWORD`.
   - `CORS_ORIGINS`, `ALLOWED_ORIGINS` dùng `https://`; `NEXT_PUBLIC_WS_URL` dùng `wss://`; không chứa tên miền cũ hay cổng `:5000`.
2. Chạy kiểm tra tự động trước khi bật dịch vụ:
   ```bash
   python scripts/pilot_preflight.py --compose-file docker-compose.prod.yml --env-file .env.prod --check-copy
   docker compose --env-file .env.prod -f docker-compose.prod.yml config -q
   ```
3. Khởi động DB & Redis trước, chạy migration bằng `lumo_migrator` qua container một lần (`--rm`), sau đó ép lại quyền DML-only cho `lumo_app`:
   ```bash
   docker compose --env-file .env.prod -f docker-compose.prod.yml up -d postgres redis
   docker compose --env-file .env.prod -f docker-compose.prod.yml run --rm \
     -e MIGRATOR_DATABASE_URL="postgresql://lumo_migrator:${LUMO_MIGRATOR_PASSWORD}@postgres:5432/${POSTGRES_DB:-lumohub_db}" \
     backend sh -c "alembic upgrade head && python scripts/provision_db_roles.py --admin-url \$MIGRATOR_DATABASE_URL --app-url \$DATABASE_URL --database ${POSTGRES_DB:-lumohub_db}"
   docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
   ```
4. Sau khi `backend` và `family-web` đạt trạng thái `healthy`, chạy kiểm tra endpoint sống:
   ```bash
   python scripts/pilot_preflight.py --compose-file docker-compose.prod.yml \
     --live-api-url http://127.0.0.1:8000 --live-web-url http://127.0.0.1:3000 --check-copy
   ```

---

## 4. Sao Lưu (`Backup`) & Diễn Tập Phục Hồi (`Restore`) Có Kiểm Chứng

- **Quy tắc tách khóa (Split-Custody):** Tệp sao lưu chỉ chứa `db.dump`, `voice_data.tar.gz` (chỉ ciphertext `AES-256-GCM`), `manifest.json` và `SHA256SUMS.txt`. **Không bao giờ** lưu `MASTER_VOICE_ENC_KEY`, `MASTER_DEVICE_SECRET_KEY` hay `SECRET_KEY` chung thư mục với bản sao lưu.
- **Sao lưu định kỳ hằng ngày & kiểm chứng ngay:**
  ```bash
  python scripts/backup_pilot.py --out-dir /var/backups/lumohub \
    --pg-container lumohub_db_prod --pg-user "$POSTGRES_ADMIN_USER" \
    --pg-db "${POSTGRES_DB:-lumohub_db}" --voice-volume lumohub_voice_data_prod --verify
  ```
- **Diễn tập hoặc phục hồi thảm họa (Restore):**
  1. Dừng `backend` và `family-web` trước khi ghi đè dữ liệu.
  2. Chạy `scripts/restore_pilot.py` kèm `--confirm-restore` (script tự xác minh `SHA256SUMS.txt` và `pg_restore --list` trước khi sửa bất kỳ byte nào, sau đó chuyển quyền sở hữu về `lumo_migrator` và khóa lại quyền DML cho `lumo_app`):
     ```bash
     python scripts/restore_pilot.py --backup-dir /var/backups/lumohub/lumo-pilot-backup-<STAMP> \
       --pg-container lumohub_db_prod --pg-user "$POSTGRES_ADMIN_USER" \
       --pg-db "${POSTGRES_DB:-lumohub_db}" --voice-volume lumohub_voice_data_prod --confirm-restore
     ```
  3. Bật lại stack và chạy `pilot_preflight.py --live-api-url ... --live-web-url ...`.

---

## 5. Cẩm Nang Xử Lý Sự Cố Thực Địa (`Incident & DR Playbook`)

| Sự cố | Dấu hiệu | Hành động xử lý nhanh |
| :--- | :--- | :--- |
| **Mất Wi-Fi tại nhà pilot** | Hub chuyển `connection_type="lte_4g"` sau 15 giây, heartbeat giãn lên 600 giây | Kiểm tra chỉ số `rssi_dbm` (CSQ) trên Hub; nhắc người nhà kiểm tra bộ phát Wi-Fi; Hub tự hồi về Wi-Fi khi ổn định 10 giây. |
| **Redis khởi động lại / mất kết nối** | Log API báo lỗi `HUB_NONCE_STORE_UNAVAILABLE` hoặc WS Pub/Sub gián đoạn | Kiểm tra `docker logs lumohub_redis_prod`; restart `redis` rồi kiểm tra `GET /health`; hạ tạm `UVICORN_WORKERS=1` nếu cần cô lập bảo trì. |
| **Thiết bị Hub thất lạc / nghi lộ secret** | Cảnh báo `HUB_AUTH_FAILED` hoặc mất kiểm soát vật lý | Vào App/Web chọn **Ngắt ghép nối (`unclaim`)**, thu hồi phiên người nhà liên quan, cấp lại khóa/serial trước khi tái sử dụng. |
| **Tài khoản người nhà bị mất điện thoại** | Nghi ngờ truy cập trái phép | Gọi `DELETE /api/v2/auth/sessions/{id}` hoặc đăng xuất từ phiên khác -> JWT (`sid`) và WebSocket `/ws/family` bị thu hồi ngay lập tức. |
| **Lộ `INTERNAL_PROXY_TOKEN` / `SECRET_KEY`** | Log xuất hiện `INTERNAL_PROXY_FORBIDDEN` hoặc bất thường BFF | Đổi token mới trên cả `backend` & `family-web`, restart hai container (`SECRET_KEY` mới ép đăng nhập lại toàn bộ phiên). |

---

## 6. Xoay Vòng Khóa Chủ (`Rotate Master Keys`)

Chạy trên máy quản trị đáng tin cậy trong cửa sổ bảo trì ngắn (khóa đọc từ biến môi trường, **không** truyền qua tham số dòng lệnh):

1. Tạo bản sao lưu kiểm chứng (`backup_pilot.py --verify`) trước khi xoay khóa.
2. Tạm dừng `backend` ghi mới, nạp cặp khóa cũ/mới vào shell và chạy thử `--dry-run`:
   ```bash
   export OLD_MASTER_VOICE_ENC_KEY="<old_32b>"
   export NEW_MASTER_VOICE_ENC_KEY="<new_32b>"
   export OLD_MASTER_DEVICE_SECRET_KEY="<old_32b>"
   export NEW_MASTER_DEVICE_SECRET_KEY="<new_32b>"
   docker compose --env-file .env.prod -f docker-compose.prod.yml run --rm \
     -e DATABASE_URL="postgresql://lumo_app:${LUMO_APP_PASSWORD}@postgres:5432/${POSTGRES_DB:-lumohub_db}" \
     -e OLD_MASTER_VOICE_ENC_KEY -e NEW_MASTER_VOICE_ENC_KEY \
     -e OLD_MASTER_DEVICE_SECRET_KEY -e NEW_MASTER_DEVICE_SECRET_KEY \
     backend python scripts/rotate_master_keys.py --voice --device --dry-run
   ```
3. Chạy thật `--apply` (script giải mã toàn bộ, mã hóa lại bằng IV mới, kiểm tra đối chiếu 100%, chỉ xóa tệp `.enc` cũ **sau khi** PostgreSQL commit thành công):
   ```bash
   docker compose --env-file .env.prod -f docker-compose.prod.yml run --rm \
     -e DATABASE_URL="postgresql://lumo_app:${LUMO_APP_PASSWORD}@postgres:5432/${POSTGRES_DB:-lumohub_db}" \
     -e OLD_MASTER_VOICE_ENC_KEY -e NEW_MASTER_VOICE_ENC_KEY \
     -e OLD_MASTER_DEVICE_SECRET_KEY -e NEW_MASTER_DEVICE_SECRET_KEY \
     backend python scripts/rotate_master_keys.py --voice --device --apply
   ```
4. Cập nhật `.env.prod` sang cặp khóa `NEW_*`, khởi động lại `backend`, kiểm tra phát thử `/voice-messages/{id}/stream` và kết nối HMAC `/ws/lumo`, sau đó `unset` toàn bộ biến `OLD_*`.

---

## 7. Phát Hành & Xác Minh Signed HTTPS OTA (`LUMO Hub v2`)

- Tuân thủ [PRODUCTION_SECURITY_OTA.md](file:///c:/Users/Nghia/Documents/LUMOHUB/firmware/lumo-hub/doc/PRODUCTION_SECURITY_OTA.md): **tuyệt đối không** lưu khóa `.pem`/`.key` trong kho mã nguồn.
- Trước khi đẩy bản firmware mới lên máy chủ CDN/HTTPS:
  ```bash
  python scripts/verify_ota_manifest.py --manifest release_ota.json \
    --current-version 2.1.0 --firmware-bin build/lumo-hub-signed.bin \
    --pubkey-pem /secure/lumo_ota_public.pem
  ```
- Firmware trên Hub kiểm tra bổ sung trước khi tải `ota_0`/`ota_1`: chỉ chấp nhận URL `https://`, trạng thái `IDLE`, SHA-256 64 ký tự hex khớp và phiên bản semver mới hơn; sau khi khởi động lại phải tự xác nhận đầy đủ storage + HAL + BLE + uplink `/ws/lumo` trong **180 giây**, nếu lỗi tự động rollback về phân vùng cũ.
- *Lưu ý hiện trạng:* Route backend phát lệnh WS `ota_update` sẽ mở ở đợt phần cứng thật sau khi hoàn tất ký/flash `sdkconfig.defaults.prod_security` trên board ESP32-S3.
