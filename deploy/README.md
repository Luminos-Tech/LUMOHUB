# Mẫu Triển Khai Reverse Proxy TLS 1.3 & WSS (`deploy/`)

Thư mục này cung cấp cấu hình mẫu cho **Nginx** ([`nginx/lumohub.conf`](./nginx/lumohub.conf)) và **Caddy** ([`caddy/Caddyfile`](./caddy/Caddyfile)) đặt trước [`docker-compose.prod.yml`](../docker-compose.prod.yml).

---

## 1. Sơ đồ định tuyến & ranh giới bảo mật

Trong `docker-compose.prod.yml`, PostgreSQL và Redis bị khóa hoàn toàn trong `internal_net`, còn 2 dịch vụ ứng dụng chỉ lắng nghe trên loopback máy chủ:

- **`127.0.0.1:3000` (`family-web` — Next.js 14 BFF):** Phục vụ giao diện Web Gia đình, Admin/Orgs và proxy `/api/v2/*` cùng origin với cookie `HttpOnly + SameSite=Strict`, kiểm tra CSRF Origin và tự chèn `X-Internal-Proxy-Token`.
- **`127.0.0.1:8000` (`backend` — FastAPI v2):** Phục vụ WebSocket `/ws/*` (`/ws/family`, `/ws/lumo`) và các endpoint `/api/v2/*` trực tiếp cho Mobile App (Bearer JWT) cùng LUMO Hub v2 (HMAC-SHA256).

Nguyên tắc định tuyến bắt buộc trên Reverse Proxy:

1. **Chấm dứt TLS 1.2/1.3 & ép HTTP -> HTTPS:** Mọi lưu lượng cổng `80` chuyển hướng `301` sang `https://`.
2. **Bảo vệ ranh giới BFF Web:** Tên miền Web (`family.luminostech.pro.vn`) chỉ chuyển `/ws/family` sang `127.0.0.1:8000`; mọi đường dẫn còn lại (bao gồm `/api/v2/*` của trình duyệt) đi qua `127.0.0.1:3000` để giữ nguyên lớp kiểm tra Origin và chặn tuyến `/api/v2/lumo/*`, `/api/v2/device/*`.
3. **Miền API cho Mobile & Hub (`api.luminostech.pro.vn`):** Chỉ mở `/health`, `/ws/family`, `/ws/lumo` (timeout `3600s` / `1h`, tắt buffering) và danh sách `/api/v2/{lumo,device,time,auth,households,elders,hubs,bands,voice-messages,schedules,checkins,incidents,push,orgs,admin}` về `127.0.0.1:8000`.
4. **Header tin cậy & xóa header giả mạo:** Luôn ghi đè `Host`, `X-Forwarded-Proto: https`, `X-Forwarded-Host` và **xóa trắng `X-Internal-Proxy-Token`** từ client ngoài Internet trước khi đẩy vào upstream (`TRUST_PROXY="true"` trên `family-web`).
5. **Security Headers:** Bật `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` và `Permissions-Policy`. Chỉ dùng các cổng dịch vụ chuẩn của LUMOHUB (`3000`, `8000`, `5432`, `6379`) và tên miền `luminostech.pro.vn`.

---

## 2. Cấu hình `.env.prod` tương ứng

Đảm bảo `.env.prod` (nằm ngoài repo) khớp với 2 tên miền triển khai:

```env
CORS_ORIGINS=https://family.luminostech.pro.vn
ALLOWED_ORIGINS=https://family.luminostech.pro.vn
NEXT_PUBLIC_WS_URL=wss://family.luminostech.pro.vn
```

Khi build `apps/family-mobile` bằng EAS (`production` profile trong `apps/family-mobile/eas.json`):

```env
EXPO_PUBLIC_API_URL=https://api.luminostech.pro.vn
EXPO_PUBLIC_WS_URL=wss://api.luminostech.pro.vn
```

---

## 3. Triển khai với Nginx

```bash
sudo cp deploy/nginx/lumohub.conf /etc/nginx/sites-available/lumohub.conf
sudo ln -sf /etc/nginx/sites-available/lumohub.conf /etc/nginx/sites-enabled/lumohub.conf
sudo mkdir -p /var/www/certbot
# Cấp chứng chỉ Let's Encrypt cho family.luminostech.pro.vn và api.luminostech.pro.vn
sudo certbot --nginx -d family.luminostech.pro.vn -d api.luminostech.pro.vn
sudo nginx -t && sudo systemctl reload nginx
```

---

## 4. Triển khai với Caddy

```bash
export ACME_EMAIL="ops@luminostech.pro.vn"
sudo cp deploy/caddy/Caddyfile /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

---

## 5. Kiểm tra sau khi bật Proxy

```bash
# Kiểm tra chuyển hướng HTTP -> HTTPS và security headers
curl -I http://family.luminostech.pro.vn
curl -I https://family.luminostech.pro.vn
curl -sS https://api.luminostech.pro.vn/health

# Chạy preflight đầy đủ trên máy chủ
python scripts/pilot_preflight.py --compose-file docker-compose.prod.yml \
  --env-file .env.prod --live-api-url http://127.0.0.1:8000 --live-web-url http://127.0.0.1:3000 --check-copy
```
