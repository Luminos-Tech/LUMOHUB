import { z } from "zod";

export const BLE_PROV_SECURITY_SCHEME = "esp_protocomm_sec1_curve25519_aes256_ctr" as const;
export const BLE_PROV_DEVICE_PREFIXES = ["PROV_LUMO_", "LUMO-PROV-"] as const;
export const BLE_PROV_ENDPOINTS = ["proto-ver", "prov-session", "prov-scan", "prov-config", "lumo-info"] as const;

export const BleSec1ProvisionInputSchema = z.object({
  serial_code: z.string().trim().min(1, "Vui lòng nhập mã máy LUMO Hub."),
  claim_pin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8}$/, "Mã PoP (claim_pin) gồm đúng 8 ký tự chữ hoa và số."),
  ssid: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên mạng Wi-Fi 2.4 GHz.")
    .max(32, "Tên Wi-Fi tối đa 32 ký tự."),
  password: z
    .string()
    .max(63, "Mật khẩu Wi-Fi tối đa 63 ký tự.")
    .refine(
      (val) => val.length === 0 || val.length >= 8,
      "Mật khẩu Wi-Fi WPA2/WPA3 cần ít nhất 8 ký tự (hoặc để trống nếu mạng mở)."
    ),
});

export type BleSec1ProvisionInput = z.infer<typeof BleSec1ProvisionInputSchema>;

export interface BleProvisionDevice {
  id: string;
  name: string;
  rssi: number;
}

export type BleProvisionStep =
  | "idle"
  | "scanning"
  | "connecting"
  | "sec1_handshake"
  | "sending_wifi"
  | "verifying"
  | "success"
  | "error";

export class BleProvisionError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "BleProvisionError";
    this.code = code;
  }
}

export interface BleProvisioningAdapter {
  isNativeBleAvailable: () => boolean;
  scanLumoHubs: (timeoutMs?: number) => Promise<BleProvisionDevice[]>;
  provisionWifiSec1: (
    deviceId: string,
    input: BleSec1ProvisionInput,
    onStep?: (step: BleProvisionStep, message: string) => void
  ) => Promise<{ connectedSsid: string }>;
}

declare global {
  // Optional bridge injected by custom native EAS Dev Client module (Phase 2.3/3)
  var __LUMO_NATIVE_BLE_PROV__: BleProvisioningAdapter | undefined;
}

export function createDefaultBleProvisioningAdapter(): BleProvisioningAdapter {
  const nativeBridge = globalThis.__LUMO_NATIVE_BLE_PROV__;
  if (
    nativeBridge &&
    typeof nativeBridge.isNativeBleAvailable === "function" &&
    typeof nativeBridge.scanLumoHubs === "function" &&
    typeof nativeBridge.provisionWifiSec1 === "function"
  ) {
    return nativeBridge;
  }

  return {
    isNativeBleAvailable: () => false,
    scanLumoHubs: async () => {
      throw new BleProvisionError(
        "BLE_NATIVE_BRIDGE_REQUIRED",
        "Trình cài đặt BLE Security 1 cần bản build native (EAS Dev Client) có quyền Bluetooth. Hiện có thể dùng Wi-Fi Captive Portal LUMO-SETUP-XXXX."
      );
    },
    provisionWifiSec1: async (_deviceId, input, onStep) => {
      const parsed = BleSec1ProvisionInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new BleProvisionError(
          "INVALID_PROVISION_INPUT",
          parsed.error.issues[0]?.message ?? "Thông tin Wi-Fi hoặc mã PoP chưa hợp lệ."
        );
      }
      onStep?.("error", "Thiết bị chưa nạp module BLE Sec1 native.");
      throw new BleProvisionError(
        "BLE_NATIVE_BRIDGE_REQUIRED",
        "Chưa phát hiện module BLE Security 1 trong phiên chạy hiện tại. Hãy dùng Captive Portal LUMO-SETUP-XXXX để cấp Wi-Fi dự phòng."
      );
    },
  };
}
