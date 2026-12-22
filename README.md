# LUMO Hub

LUMO Hub is an assistive-technology project by Luminos Tech. The product vision is an AI companion ecosystem for older adults and people with disabilities: simple voice interaction, calendar and reminder support, family connection, and privacy-conscious safety monitoring without cameras.

This repository contains the current software platform and an ESP32 Hub prototype. The project proposal also describes future hardware, wearable fall detection, private AI infrastructure, care-organization pilots, and insurance distribution. Those proposal items are marked as roadmap items below and must not be presented as completed features.

## Current Status

Implemented in this repository:

- FastAPI v2.1 API (`backend/app/routes/v2/`) with PostgreSQL 16 (`lumo_app` / `lumo_migrator` dual-role RBAC), Redis 7 multi-worker state/pub-sub, Alembic migrations, JWT session-bound authentication (`sid`), encrypted voice storage (AES-256-GCM + HKDF), HMAC-SHA256 Hub authentication, FCM/APNs/Expo/Web Push, and admin/B2B operations.
- Monorepo client apps sharing `@lumohub/family-shared` (`packages/family-shared/`):
  - `apps/family-web/`: Next.js 15 App Router family dashboard (`/binh-an`, `/loi-nhan`, `/lich-nhac`, `/quet-ma`, `/tai-khoan`, `/orgs`, `/admin`) with strict HttpOnly SameSite=Strict BFF proxy (`/api/v2/[...path]`). Legacy v1 `frontend-web/` is archived under Git tag `archive/legacy-v1`.
  - `apps/family-mobile/`: Expo React Native companion app with `expo-secure-store` tokens, BLE Sec1 provisioning, push notifications, and offline voice caching.
- ESP-IDF firmware for both prototypes (Zero-UI — OLED module permanently removed since `v0.5.1`):
  - `firmware/lumo-hub/`: ESP32-S3 Hub (`2.1.0-phase3.1`) with Wi-Fi + BLE Sec1 Curve25519/PoP provisioning + Captive Portal fallback, I2S mic/audio streaming, GPIO42 physical button gestures, LittleFS + atomic WAV SHA-256 voice sync, signed HTTPS OTA, NimBLE Central 2-band whitelist bonding (`0x02` telemetry + `0x03` 10 Hz IMU stream), optional 4G LTE PPPoS failover scaffolding, and compile-time selectable on-device IMU TinyML (`LumoEventMLP` default; switchable to `Compact RF-25`, `LumoBurst1DCNN`, or ensemble).
  - `firmware/lumo-band/`: ESP32-C3 (`v0.6.0-phase3.1-unified`) + MPU6050 BLE wearable sensor node (plus initial nRF52840/Zephyr scaffold under `firmware/lumo-band/nrf52840/`).
- `ml_pipeline/`: Dataset builder (combining real SisFall, Kaggle ADL, and 3D biomechanics), training, stress-testing, Hugging Face publishing, and zero-dependency C99 weight export (`Compact RF-25`, `LumoEventMLP`, `LumoBurst1DCNN`).

Roadmap or proposal-level capabilities include the production 4G Hub, nRF52840 + MPU6050 BLE fall-detection wearable, activity trend analytics, abnormal-silence escalation, self-hosted private LLM infrastructure, clinical validation, and insurance integration.

## Product Direction

The intended experience is voice-first and accessible: an older adult should not need to learn a complex application or carry a smartphone for the core interaction. A physical check-in button, scheduled family voice recordings, reminders, and conversational prompts are designed to support independence and reduce isolation.

The proposal's planned wearable uses a six-axis IMU and a three-phase fall-detection algorithm (free fall -> impact -> prolonged immobility). Its targets are BLE 5.0, a CR2450 battery lasting one to three years, IP67 protection, and a lightweight non-medical design. These are targets requiring hardware validation, pilot data, certification, and production testing.

The proposal positions the product for B2C, B2B, and B2B2C distribution through families, nursing homes, disability support organizations, and insurance add-on services. The proposal prices are planning assumptions, not audited commercial commitments.

## Architecture

```text
ESP32-S3 LUMO Hub + LUMO Band (BLE 5.0)
          | WSS (/ws/lumo), HTTPS + HMAC (/api/v2/lumo/*, /api/v2/device/*)
          v
FastAPI backend :8000 ---- PostgreSQL 16 :5432 + Redis 7 :6379
          |
          +-- REST API v2 (/api/v2/*)
          +-- Realtime WebSockets (/ws/lumo for Hub HMAC, /ws/family for JWT)
          +-- AES-256-GCM Voice Vault + Signed OTA + Push (Web/FCM/APNs/Expo)
          ^
Next.js BFF + Web (:3000) / Expo Mobile
  same-origin /api/v2 proxy -> INTERNAL_API_URL (HttpOnly refresh cookie)
```

Backend entry point: `backend/app/main.py` (`app.main:app`). Production enforces `V2_STRICT_SECRETS=true` and `DEV_CREATE_ALL=false` (migrations via Alembic `lumo_migrator`). Legacy v1 `frontend-web/` was archived under Git tag `archive/legacy-v1`.

Firmware entry point: `firmware/lumo-hub/main/Lumo-LuminosTech.c` with modules under `main/{wifi,ble,hw,audio,button,mic,record,storage,net,ota,fsm,device_control}`. Band firmware is under `firmware/lumo-band/`.

## Repository Layout

```text
apps/
  family-web/                    Next.js 15 Family / Org / Admin BFF & dashboard
  family-mobile/                 Expo React Native mobile companion app
packages/
  family-shared/                 Shared TypeScript schemas, HTTP/WS client & Zustand store
backend/                         FastAPI application
  app/routes/v2/                 v2.1 REST & WebSocket endpoints
  app/models/                    SQLAlchemy models (v1 + v2)
  app/schemas/v2/                Pydantic v2 contracts
  app/services/v2/               AES-GCM voice vault, Redis state, Pub/Sub, Push, AI
  app/crud/v2/                   Database & atomic quota/session operations
  alembic/                       Database migrations
  tests/                         Backend unit & PostgreSQL/Redis security test suites
deploy/                          Nginx, Caddy, and pilot systemd/TLS reverse-proxy configs
firmware/
  lumo-hub/                      ESP32-S3 Hub ESP-IDF firmware (Zero-UI, TinyML, HMAC/OTA)
  lumo-band/                     ESP32-C3 + MPU6050 BLE wearable (+ nRF52840 scaffold)
ml_pipeline/                     5-class IMU TinyML dataset, training, C99 export & HF tools
docs/                            Architecture guides, pilot runbook, and MCP setup
scripts/                         Pilot preflight, backup/restore, OTA signing & Hub sim
docker-compose.yml               Local development stack (PostgreSQL, Redis, FastAPI, Web)
docker-compose.prod.yml          Hardened pilot/prod compose (read-only rootfs, least privilege)
AGENTS.md                        Agent and architecture guidance
LICENSE                          Apache License 2.0
```

## On-Device IMU TinyML Fall & False-Alert Engine

`lumo-hub` (`ESP32-S3`) runs TinyML inference centrally ([`lumo_imu_ai.c`](firmware/lumo-hub/main/ble/lumo_imu_ai.c)) while `lumo-band` remains a lightweight pure BLE IMU sensor transmitter (matching the target low-power `nRF` wearable architecture). To save Flash/RAM, **only the selected model's weights are compiled into firmware**:

* **Active default (`LUMO_AI_ACTIVE_MODEL = LUMO_AI_MODEL_MLP`):** **`LumoEventMLP`** (`19,983 B` text / `2,556 B` bss in `lumo_imu_ai.o`, **99.73%** accuracy, **0.00%** Wrist/Drop FAR, **0.82–0.97 ms** inference on ESP32-S3).
* **1-line model switching** in [`lumo_imu_ai.h`](firmware/lumo-hub/main/ble/lumo_imu_ai.h): set `#define LUMO_AI_ACTIVE_MODEL` to `LUMO_AI_MODEL_MLP` (`1`), `LUMO_AI_MODEL_RF25` (`2`), `LUMO_AI_MODEL_CNN` (`3`), or `LUMO_AI_MODEL_ENSEMBLE` (`4`).

The Hub evaluates `3.0s` windows (`30 samples x 6 IMU channels` @ `10 Hz`) trained on a 30,000-window 5-class dataset to eliminate everyday false alerts (clapping, table slap, martial-arts hand strikes, or taking off and dropping the band) while preserving fall sensitivity:

1. **`0: NORMAL_ADL`** — Walking, sitting, everyday motion
2. **`1: WRIST_SHOCK_FALSE_ALERT`** — High-G wrist shock without body collapse or prolonged immobility
3. **`2: DEVICE_DROP_OFF_WRIST`** — Free-fall/drop onto a rigid surface with zero post-impact physiological micro-tremor
4. **`3: SOFT_FALL_RECOVERING`** — Fall/stumble followed by self-recovery motion (prompts Hub voice check-in)
5. **`4: CRITICAL_FALL_IMMOBILE`** — High-G fall with torso/wrist orientation tilt (`~85 deg`) and prolonged immobility (confirmed emergency alert)

### Ensemble Architecture & Measured Benchmarks (`0.20 * CNN + 0.40 * MLP + 0.40 * RF`)

| Model | Input & Footprint | Held-out Test (`N=4,500`) | Wrist / Drop FAR | ESP32-S3 Hub Latency (`COM10`) |
| --- | --- | :---: | :---: | :---: |
| **Compact RF-25** (`lumo_hub_rf_model.h`) | 16 physics features, ~62.7 KB (`25` trees) | **99.87%** | **0.00% / 0.00%** | **0.43 – 1.03 ms** |
| **LumoEventMLP** (`lumo_hub_feature_model.h`) | 16 physics features, `13.5 KB` (`3,232` MACs) | **99.73%** | **0.00% / 0.00%** | **0.82 – 0.97 ms** |
| **LumoBurst1DCNN** (`lumo_hub_cnn_model.h`) | Raw `[30 x 6]` window, `21.3 KB` (`58,368` MACs) | **98.38%** | 0.11% / 0.00% | **13.6 – 13.8 ms** |

### BLE Dual-Packet Architecture (`lumo-band` -> `lumo-hub`)

- **`0x02` (12 bytes @ 1 Hz):** Compact telemetry packet (`version`, `state`, `hr`, `steps`, `battery`; `reserved0=0xFF`, `reserved1=0` on pure BLE Band firmware).
- **`0x03` (20 bytes @ 0.5 Hz idle -> 10 Hz burst for 5s on `|a| >= 2.5g`):** Raw calibrated 6-axis `MPU6050` payload streamed over BLE to the ESP32-S3 Hub, which buffers `1.8s` post-impact (`18` samples + `12` pre-impact samples = `3.0s`) and runs the 3-model ensemble.
- **Hugging Face Models & Dataset:**
  - Approach 1 (`1D-CNN`): https://huggingface.co/fragilov/lumohub-imu-burst-1dcnn
  - Approach 2 (`Physics-MLP` + `lumo_hub_rf_model.h`): https://huggingface.co/fragilov/lumohub-imu-event-mlp
  - 5-Class Benchmark Dataset: https://huggingface.co/datasets/fragilov/lumohub-imu-fall-5class-dataset

## Backend API & Realtime (v2.1)

Production (`V2_STRICT_SECRETS=true`) exposes `/api/v2/*` and `/ws/{family,lumo}` (legacy `/api/v1` and `/ws/stream` are disabled in strict v2 mode):

| Area | Primary Routes |
| --- | --- |
| Auth & Account | `POST /api/v2/auth/{register,login,refresh,logout}`, `GET / PATCH /api/v2/auth/me`, `POST /api/v2/auth/change-password`, `/api/v2/auth/sessions*` |
| Households | `GET/POST /api/v2/households`, `POST /api/v2/households/join`, `GET/PATCH /api/v2/households/{id}` |
| Family Care | `/api/v2/incidents`, `/api/v2/households/*/schedules`, `/api/v2/schedules/*`, `/api/v2/households/*/voice-messages` |
| Hub Devices (HMAC) | `/api/v2/{time,checkins}`, `/api/v2/lumo/{telemetry,audio}`, `/api/v2/device/{tts/{job_id},voice-messages*}` |
| Push & Orgs & Admin | `/api/v2/push/*`, `/api/v2/orgs/*`, `/api/v2/admin/*` |
| Realtime WebSockets | `/ws/family` (cookie/Bearer JWT), `/ws/lumo` (HMAC-SHA256 Hub headers) |

Health check: `GET /health` returns `{"status":"ok","service":"LumoHub API"}`.

## Technology

Backend: Python, FastAPI 0.165, Uvicorn, SQLAlchemy 2, PostgreSQL 16, Redis 7, Alembic, Pydantic 2, JWT (`HS256`), Argon2id (with legacy bcrypt fallback), cryptography (AES-GCM/HKDF/Ed25519), APScheduler, Google GenAI, Groq, HTTPX (HTTP/2 APNs), and pywebpush.

Frontend & Mobile: pnpm workspaces, Turbo, TypeScript, Next.js 15 (`apps/family-web`), Expo React Native (`apps/family-mobile`), `expo-secure-store`, Tailwind CSS, Zustand, Zod, and Lucide.

Firmware: ESP-IDF/C, FreeRTOS, Wi-Fi + BLE Sec1 Provisioning, NimBLE Central, I2S audio, LittleFS, GPIO42 buttons, SNTP, cJSON, and optional 4G PPPoS failover (OLED permanently removed). An experimental nRF52840 + Zephyr target lives in `firmware/lumo-band/nrf52840/` (Zephyr 3.7 build verified; pending bench hardware test).

## Configuration & Running

See `backend/.env.example` and `apps/family-web/.env.local.example` (never commit `.env*` secrets or keys). For pilot deployment runbooks, see [docs/PILOT_OPERATIONS_RUNBOOK.md](docs/PILOT_OPERATIONS_RUNBOOK.md) and `deploy/`. For ESP32 hardware wiring, ESP-IDF flashing, HMAC provisioning, and Web/Mobile pairing handoff, see [docs/ESP32_FIRMWARE_BACKEND_APP_GUIDE.md](docs/ESP32_FIRMWARE_BACKEND_APP_GUIDE.md).

```powershell
# Monorepo workspace verification (repo root)
pnpm install --frozen-lockfile
pnpm --filter @lumohub/family-shared run typecheck
pnpm --filter @lumohub/family-shared run test:contracts
pnpm --filter @lumohub/family-web run build
pnpm --filter @lumohub/family-mobile run test

# Pilot preflight & firmware C <-> backend parity
python scripts/pilot_preflight.py --compose-file docker-compose.prod.yml --check-copy
python firmware/lumo-hub/tests/host_verify/verify_protocol_parity.py
```

## Security and Product Limits

- Passwords are hashed with Argon2id (with legacy bcrypt fallback); JWT access and refresh sessions are stored and validated by the backend.
- Admin routes require admin authorization; user routes are scoped to the current user.
- Pydantic validation, SQLAlchemy parameters, and configured CORS provide baseline protections, not a complete security review.
- Current AI routes call external providers. Do not describe the current deployment as fully self-hosted or third-party-free.
- LUMO Hub is a prototype and is not currently a certified medical device, emergency-response service, or diagnostic system.
- Any fall-detection accuracy, battery life, IP67 rating, cognitive analysis, or insurance savings claim requires measured evidence and appropriate regulatory review.

## MCP and Agent Setup

See [docs/MCP_SETUP.md](docs/MCP_SETUP.md) for the project-local MCP configuration and progressive memory files. See [AGENTS.md](AGENTS.md) for source-verified architecture, roadmap boundaries, and coding-agent rules.

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) for details.
