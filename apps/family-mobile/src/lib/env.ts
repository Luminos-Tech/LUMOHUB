const DEFAULT_LAN_API_ORIGIN = "http://192.168.1.50:8000";

const LEGACY_HOSTS = [
  "lumohub.luminostech.tech",
  "api.luminostech.tech",
] as const;

declare const __DEV__: boolean | undefined;

function isReleaseBundle(): boolean {
  return typeof __DEV__ !== "undefined" && __DEV__ === false;
}

export function sanitizeServiceOrigin(rawOrigin: string | undefined, fallback: string): string {
  const trimmed = (rawOrigin ?? "").trim().replace(/\/+$/, "");
  if (isReleaseBundle()) {
    if (!trimmed) {
      throw new Error("Release build requires HTTPS EXPO_PUBLIC_API_URL.");
    }
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== "https:" ||
      parsed.port === "5000" ||
      LEGACY_HOSTS.some((h) => parsed.hostname.toLowerCase() === h)
    ) {
      throw new Error("Invalid production EXPO_PUBLIC_API_URL.");
    }
    return parsed.origin;
  }
  const candidate = trimmed || fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.port === "5000") {
      return fallback;
    }
    if (LEGACY_HOSTS.some((h) => parsed.hostname.toLowerCase() === h)) {
      return fallback;
    }
    return parsed.origin;
  } catch {
    return fallback;
  }
}

export function getApiOrigin(envOverride?: Record<string, string | undefined>): string {
  const raw = envOverride
    ? envOverride["EXPO_PUBLIC_API_URL"]
    : process.env.EXPO_PUBLIC_API_URL;
  return sanitizeServiceOrigin(raw, DEFAULT_LAN_API_ORIGIN);
}

export function getApiConfigError(): string | null {
  try {
    getApiOrigin();
    return null;
  } catch {
    return "Bản cài đặt LUMO thiếu địa chỉ HTTPS hợp lệ. Vui lòng liên hệ đội hỗ trợ.";
  }
}

export function getApiV2BaseUrl(envOverride?: Record<string, string | undefined>): string {
  return `${getApiOrigin(envOverride)}/api/v2`;
}

export function getWsBaseUrl(envOverride?: Record<string, string | undefined>): string {
  const apiUrl = new URL(getApiOrigin(envOverride));
  const rawWs = envOverride
    ? envOverride["EXPO_PUBLIC_WS_URL"]
    : process.env.EXPO_PUBLIC_WS_URL;
  const trimmed = (rawWs ?? "").trim().replace(/\/+$/, "");
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.port !== "5000" &&
        parsed.hostname === apiUrl.hostname &&
        !LEGACY_HOSTS.some((h) => parsed.hostname.toLowerCase() === h) &&
        (isReleaseBundle() ? parsed.protocol === "wss:" : parsed.protocol === "ws:" || parsed.protocol === "wss:")
      ) {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Fall through to derived origin
    }
  }
  const wsProto = apiUrl.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProto}//${apiUrl.host}`;
}

export function getEnvEasProjectId(envOverride?: Record<string, string | undefined>): string | undefined {
  const raw = envOverride
    ? envOverride["EXPO_PUBLIC_EAS_PROJECT_ID"]
    : process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  const clean = (raw ?? "").trim();
  return clean.length > 0 ? clean : undefined;
}
