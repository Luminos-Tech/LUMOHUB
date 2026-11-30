import {
  BLE_PROV_DEVICE_PREFIXES,
  BLE_PROV_ENDPOINTS,
  BLE_PROV_SECURITY_SCHEME,
  BleProvisionError,
  type BleProvisioningAdapter,
  BleSec1ProvisionInputSchema,
} from "./ble-provisioning";

export const REQUIRED_BLE_BRIDGE_METHODS = [
  "isNativeBleAvailable",
  "scanLumoHubs",
  "provisionWifiSec1",
] as const;

export interface NativeBleRuntimeInfo {
  appOwnership?: string | null;
  executionEnvironment?: string | null;
}

export type BleAdapterValidationResult =
  | { ok: true; adapter: BleProvisioningAdapter }
  | {
      ok: false;
      code: "BLE_NATIVE_BRIDGE_INVALID";
      message: string;
      missingMethods: string[];
    };

export interface NativeBleBridgeStatus {
  registered: boolean;
  available: boolean;
  isExpoGo: boolean;
  scheme: typeof BLE_PROV_SECURITY_SCHEME;
  prefixes: readonly string[];
  endpoints: readonly string[];
  message: string;
}

export function isExpoGoEnvironment(runtime?: NativeBleRuntimeInfo): boolean {
  if (!runtime) return false;
  return (
    runtime.executionEnvironment === "storeClient" ||
    runtime.appOwnership === "expo"
  );
}

export function validateBleProvisioningAdapter(
  candidate: unknown
): BleAdapterValidationResult {
  if (!candidate || typeof candidate !== "object") {
    return {
      ok: false,
      code: "BLE_NATIVE_BRIDGE_INVALID",
      message:
        "Module BLE native không hợp lệ: cần một đối tượng cài đặt đủ giao diện BleProvisioningAdapter.",
      missingMethods: [...REQUIRED_BLE_BRIDGE_METHODS],
    };
  }

  const record = candidate as Record<string, unknown>;
  const missingMethods = REQUIRED_BLE_BRIDGE_METHODS.filter(
    (methodName) => typeof record[methodName] !== "function"
  );

  if (missingMethods.length > 0) {
    return {
      ok: false,
      code: "BLE_NATIVE_BRIDGE_INVALID",
      message: `Module BLE native thiếu phương thức bắt buộc: ${missingMethods.join(", ")}.`,
      missingMethods,
    };
  }

  return {
    ok: true,
    adapter: candidate as BleProvisioningAdapter,
  };
}

export function registerNativeBleProvisioningBridge(
  adapter: unknown,
  runtime?: NativeBleRuntimeInfo
): BleProvisioningAdapter {
  if (isExpoGoEnvironment(runtime)) {
    throw new BleProvisionError(
      "BLE_EXPO_GO_UNSUPPORTED",
      "Expo Go không hỗ trợ module native esp-idf-provisioning cho BLE Security 1. Vui lòng chạy bằng EAS Dev Client (profile development) hoặc cấu hình Wi-Fi qua Captive Portal LUMO-SETUP-XXXX."
    );
  }

  const validated = validateBleProvisioningAdapter(adapter);
  if (!validated.ok) {
    throw new BleProvisionError(validated.code, validated.message);
  }

  globalThis.__LUMO_NATIVE_BLE_PROV__ = validated.adapter;
  return validated.adapter;
}

export function unregisterNativeBleProvisioningBridge(): void {
  globalThis.__LUMO_NATIVE_BLE_PROV__ = undefined;
}

export function getNativeBleBridgeStatus(
  runtime?: NativeBleRuntimeInfo
): NativeBleBridgeStatus {
  const isExpoGo = isExpoGoEnvironment(runtime);
  const current = globalThis.__LUMO_NATIVE_BLE_PROV__;
  const validated = validateBleProvisioningAdapter(current);

  let available = false;
  if (!isExpoGo && validated.ok) {
    try {
      available = Boolean(validated.adapter.isNativeBleAvailable());
    } catch {
      available = false;
    }
  }

  let message: string;
  if (isExpoGo) {
    message =
      "Đang chạy trên Expo Go nên chưa nạp được module BLE Security 1 native. Cần bản EAS Dev Client hoặc dùng Captive Portal LUMO-SETUP-XXXX.";
  } else if (validated.ok && available) {
    message = `BLE Security 1 (${BLE_PROV_SECURITY_SCHEME}) đã sẵn sàng trên EAS Dev Client.`;
  } else if (validated.ok) {
    message =
      "Đã đăng ký bridge BLE Security 1 nhưng phần cứng Bluetooth chưa sẵn sàng hoặc thiếu quyền truy cập.";
  } else {
    message =
      "Chưa đăng ký bridge BLE native (globalThis.__LUMO_NATIVE_BLE_PROV__). Hãy dùng EAS Dev Client có esp-idf-provisioning hoặc Captive Portal LUMO-SETUP-XXXX.";
  }

  return {
    registered: validated.ok,
    available,
    isExpoGo,
    scheme: BLE_PROV_SECURITY_SCHEME,
    prefixes: BLE_PROV_DEVICE_PREFIXES,
    endpoints: BLE_PROV_ENDPOINTS,
    message,
  };
}

export function createEspIdfBleBridgeStub(
  runtime?: NativeBleRuntimeInfo
): BleProvisioningAdapter {
  const expoGo = isExpoGoEnvironment(runtime);
  const errorCode = expoGo ? "BLE_EXPO_GO_UNSUPPORTED" : "BLE_NATIVE_BRIDGE_REQUIRED";
  const errorMessage = expoGo
    ? "Expo Go không hỗ trợ BLE Security 1 (esp-idf-provisioning). Hãy build EAS Dev Client với profile development hoặc dùng Captive Portal LUMO-SETUP-XXXX."
    : "Chưa gắn module native esp-idf-provisioning vào globalThis.__LUMO_NATIVE_BLE_PROV__. Có thể cấu hình Wi-Fi qua Captive Portal LUMO-SETUP-XXXX.";

  return {
    isNativeBleAvailable: () => false,
    scanLumoHubs: async () => {
      throw new BleProvisionError(errorCode, errorMessage);
    },
    provisionWifiSec1: async (_deviceId, input, onStep) => {
      const parsed = BleSec1ProvisionInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new BleProvisionError(
          "INVALID_PROVISION_INPUT",
          parsed.error.issues[0]?.message ?? "Thông tin Wi-Fi hoặc mã PoP chưa hợp lệ."
        );
      }
      onStep?.("error", errorMessage);
      throw new BleProvisionError(errorCode, errorMessage);
    },
  };
}
