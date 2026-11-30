# LUMO Gia đình Mobile (`@lumohub/family-mobile`)

Ứng dụng di động dành cho người chăm sóc trong hệ sinh thái **LUMO Hub v2.1** (Expo SDK 52, React Native 0.76, NativeWind, `expo-secure-store`).

> **Lưu ý nguyên mẫu:** Đây là ứng dụng thử nghiệm hỗ trợ gia đình (không phải thiết bị y tế hay dịch vụ cấp cứu chuyên nghiệp). Dữ liệu hội thoại AI trong giai đoạn pilot dưới 300 thiết bị vẫn đi qua các nhà cung cấp cloud theo cấu hình máy chủ.

---

## 1. Biến môi trường & Bảo mật phiên

- Sao chép [`.env.example`](./.env.example) thành `.env` (không commit `.env`).
- Chỉ dùng biến công khai `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`, `EXPO_PUBLIC_EAS_PROJECT_ID`.
- Refresh Token và Push Token được lưu trong **`expo-secure-store`** (`Keychain` / `Keystore`). Không dùng cơ chế lưu trữ trình duyệt/không mã hóa hoặc cổng dịch vụ ngoài cấu hình LUMOHUB (`3000`/`8000`/`5432`).

```bash
pnpm --filter @lumohub/family-mobile run typecheck
pnpm --filter @lumohub/family-mobile run lint -- --max-warnings 0
pnpm --filter @lumohub/family-mobile run test
pnpm --filter @lumohub/family-mobile run build
```

---

## 2. EAS Build Profiles (`eas.json`)

File [`eas.json`](./eas.json) định nghĩa 3 profile chuẩn EAS CLI (không chứa secret hardcode):

| Profile | Mục đích | `APP_VARIANT` | Kênh phân phối | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `development` | EAS Dev Client (hỗ trợ BLE native, Push, Camera QR) | `development` | `internal` (`apk` / thiết bị iOS) | Trỏ LAN dev `:8000`, cần nạp `EXPO_PUBLIC_*` theo mạng nội bộ |
| `preview` | Bản thử nghiệm nội bộ trước pilot | `preview` | `internal` (`apk`) | Trỏ `https://staging-api.luminostech.pro.vn` & `wss://...` |
| `production` | Bản phát hành Store (`aab` Android / `ipa` iOS) | `production` | `store` (`autoIncrement`) | Trỏ `https://api.luminostech.pro.vn` & `wss://...` |

Lệnh build mẫu bằng EAS CLI:

```bash
# Cài EAS Dev Client để test BLE Security 1 + Push + Audio trên máy thật
eas build --profile development --platform android
eas build --profile development --platform ios

# Build staging & production (nạp EXPO_PUBLIC_EAS_PROJECT_ID qua EAS Env/Secrets)
eas build --profile preview --platform android
eas build --profile production --platform all
```

---

## 3. Tích hợp Native BLE Security 1 (`esp-idf-provisioning`)

`LUMO Hub v2` sử dụng **BLE Provisioning Security 1** (`Curve25519` + PoP = `claim_pin` 8 ký tự). **Expo Go không hỗ trợ module native `esp-idf-provisioning`**, do đó:

- Khi chạy trên Expo Go hoặc chưa gắn native module, `createDefaultBleProvisioningAdapter()` trả về thông báo tiếng Việt trung thực và hướng dẫn dùng **Wi-Fi Captive Portal `LUMO-SETUP-XXXX`** dự phòng.
- Khi build bằng **EAS Dev Client** (`development`) hoặc native release (`preview` / `production`), tầng khởi tạo native gọi `registerNativeBleProvisioningBridge(...)` từ [`src/lib/ble-native-bridge.ts`](./src/lib/ble-native-bridge.ts) để gán `globalThis.__LUMO_NATIVE_BLE_PROV__` trước khi mở `BleProvisionModal`:

```ts
import Constants from "expo-constants";
import { registerNativeBleProvisioningBridge } from "@/lib/ble-native-bridge";
import { BLE_PROV_DEVICE_PREFIXES, BLE_PROV_ENDPOINTS } from "@/lib/ble-provisioning";

registerNativeBleProvisioningBridge(
  {
    isNativeBleAvailable: () => true,
    scanLumoHubs: async (timeoutMs = 5000) => {
      // Quét thiết bị có prefix trong BLE_PROV_DEVICE_PREFIXES ("PROV_LUMO_", "LUMO-PROV-")
      // qua native module esp-idf-provisioning trong timeoutMs
      return [];
    },
    provisionWifiSec1: async (deviceId, input, onStep) => {
      onStep?.("sec1_handshake", "Đang bắt tay Curve25519 + PoP...");
      // Kết nối deviceId, thiết lập Security 1 với PoP = input.claim_pin,
      // gửi cấu hình Wi-Fi (input.ssid, input.password) qua BLE_PROV_ENDPOINTS
      onStep?.("verifying", "Đang xác nhận Hub kết nối Wi-Fi...");
      return { connectedSsid: input.ssid };
    },
  },
  {
    appOwnership: Constants.appOwnership,
    executionEnvironment: Constants.executionEnvironment,
  }
);
```

Kiểm tra nhanh trạng thái bridge bằng `getNativeBleBridgeStatus(...)` (trả về `{ registered, available, isExpoGo, scheme, prefixes, endpoints, message }`).

---

## 4. Near-Field Band Pairing (Tab Thiết bị)

Khi chủ hộ (`owner`) nhấn nhanh **3 lần** nút giữa trên LUMO Hub để vào Near-Field Pair Mode (`RSSI > -55 dBm`), Hub gửi sự kiện `band_discovered` lên `/ws/lumo`, Backend chuyển tiếp sự kiện `band.discovered` tới phiên `owner` trên `/ws/family`. Trong [`BandManagerCard.tsx`](./src/features/thiet-bi/BandManagerCard.tsx), [`NearFieldBandBanner.tsx`](./src/features/thiet-bi/NearFieldBandBanner.tsx) hiển thị thẻ gợi ý gồm `ble_mac`, `RSSI dBm`, khe gợi ý (`1` hoặc `2`), lựa chọn kiểu đeo (`wrist_band` / `chest_pendant`) và nút **"Ghép nối vòng vừa tìm thấy"** gọi `pairBand`, sau đó xóa banner qua `clearBandDiscovery()`.
