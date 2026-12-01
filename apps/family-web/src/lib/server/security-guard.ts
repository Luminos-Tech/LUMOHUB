import crypto from "node:crypto";
import { NextResponse } from "next/server";

const ALLOWED_FIRST_SEGMENTS = new Set([
  "time",
  "auth",
  "households",
  "elders",
  "hubs",
  "bands",
  "voice-messages",
  "schedules",
  "incidents",
  "push",
  "orgs",
  "admin",
]);

const FORBIDDEN_PREFIXES = new Set(["lumo", "device"]);

export const MAX_JSON_BODY_BYTES = 1024 * 1024; // 1 MB
export const MAX_VOICE_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB

export function createErrorEnvelope(
  code: string,
  message: string,
  status: number
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        request_id: `bff_${crypto.randomBytes(8).toString("hex")}`,
      },
    },
    { status }
  );
}

function parseConfiguredOrigins(): Set<string> {
  const origins = new Set<string>();
  const raw = process.env.ALLOWED_ORIGINS || "";
  for (const item of raw.split(",")) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      origins.add(new URL(trimmed).origin);
    } catch {
      // Ignore malformed origin config entries
    }
  }
  return origins;
}

function getAllowedRequestOrigins(request: Request): Set<string> {
  const allowed = parseConfiguredOrigins();
  if (process.env.ALLOWED_ORIGINS?.trim()) return allowed;
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // Ignore malformed request URL
  }
  const trustProxy = process.env.TRUST_PROXY === "true";
  const rawHost = trustProxy
    ? request.headers.get("x-forwarded-host") || request.headers.get("host")
    : request.headers.get("host");
  if (rawHost) {
    const cleanHost = rawHost.split(",")[0]?.trim();
    if (cleanHost) {
      const forwardedProto = trustProxy
        ? request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
        : undefined;
      const proto =
        forwardedProto === "https" || forwardedProto === "http"
          ? forwardedProto
          : request.url.startsWith("https://")
            ? "https"
            : "http";
      allowed.add(`${proto}://${cleanHost}`);
    }
  }
  return allowed;
}

export function verifySameOrigin(request: Request): NextResponse | null {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return createErrorEnvelope(
      "CSRF_ORIGIN_MISMATCH",
      "Yêu cầu ghi không hợp lệ từ nguồn bên ngoài.",
      403
    );
  }

  const allowed = getAllowedRequestOrigins(request);
  const originHeader = request.headers.get("origin");
  if (originHeader) {
    try {
      const origin = new URL(originHeader).origin;
      if (allowed.has(origin)) return null;
    } catch {
      // Fall through to 403
    }
    return createErrorEnvelope(
      "CSRF_ORIGIN_MISMATCH",
      "Nguồn gửi yêu cầu không khớp với ứng dụng LUMO.",
      403
    );
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      if (allowed.has(refererOrigin)) return null;
    } catch {
      // Fall through to 403
    }
  }

  return createErrorEnvelope(
    "CSRF_ORIGIN_MISMATCH",
    "Thiếu thông tin xác thực nguồn gửi yêu cầu.",
    403
  );
}

const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

export function sanitizeProxyPath(
  rawSegments: string[] | undefined
): { path: string } | { error: NextResponse } {
  if (!rawSegments || rawSegments.length === 0) {
    return {
      error: createErrorEnvelope("ROUTE_NOT_FOUND", "Đường dẫn API không tồn tại.", 404),
    };
  }
  const encoded: string[] = [];
  for (const seg of rawSegments) {
    if (
      !seg ||
      seg === "." ||
      seg === ".." ||
      seg.includes("%") ||
      seg.includes("/") ||
      seg.includes("\\") ||
      !SAFE_SEGMENT_RE.test(seg)
    ) {
      return {
        error: createErrorEnvelope("INVALID_PATH", "Đường dẫn yêu cầu không hợp lệ.", 400),
      };
    }
    encoded.push(encodeURIComponent(seg));
  }

  const first = encoded[0];
  if (!first || FORBIDDEN_PREFIXES.has(first)) {
    return {
      error: createErrorEnvelope("FORBIDDEN_DEVICE_ROUTE", "Trình duyệt không được truy cập tuyến thiết bị.", 403),
    };
  }
  if (!ALLOWED_FIRST_SEGMENTS.has(first)) {
    return {
      error: createErrorEnvelope("ROUTE_NOT_FOUND", "Đường dẫn API không tồn tại.", 404),
    };
  }
  return { path: encoded.join("/") };
}

export async function readBoundedBody(
  request: Request,
  maxBytes: number
): Promise<{ body: ArrayBuffer } | { error: NextResponse }> {
  const lenHeader = request.headers.get("content-length");
  if (lenHeader) {
    const parsed = Number(lenHeader);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      return {
        error: createErrorEnvelope(
          "PAYLOAD_TOO_LARGE",
          "Dữ liệu gửi lên vượt quá dung lượng cho phép.",
          413
        ),
      };
    }
  }
  if (!request.body) {
    return { body: new ArrayBuffer(0) };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (total + value.byteLength > maxBytes) {
        await reader.cancel("Payload exceeds maximum allowed size");
        return {
          error: createErrorEnvelope(
            "PAYLOAD_TOO_LARGE",
            "Dữ liệu gửi lên vượt quá dung lượng cho phép.",
            413
          ),
        };
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { body: out.buffer };
}
