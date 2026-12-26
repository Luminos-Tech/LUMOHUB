import { NextResponse } from "next/server";
import {
  applyUpstreamCookies,
  buildUpstreamHeaders,
  clearAuthCookies,
  getBffConfig,
  redactAuthBodyIfNeeded,
} from "@/lib/server/bff-auth";
import {
  createErrorEnvelope,
  MAX_JSON_BODY_BYTES,
  MAX_VOICE_UPLOAD_BYTES,
  readBoundedBody,
  sanitizeProxyPath,
  verifySameOrigin,
} from "@/lib/server/security-guard";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const VOICE_UPLOAD_PATH_RE =
  /^households\/\d+\/voice-messages(?:\/(?:greeting|health|checkin|medicine|custom|custom_[a-z0-9]{4,12}))?$/;

function resolveAllowedContentType(rawHeader: string | null): string {
  const lower = (rawHeader || "application/json").toLowerCase().trim();
  if (lower.startsWith("application/json")) return "application/json; charset=utf-8";
  if (lower.startsWith("audio/")) return lower.split(";")[0]?.trim() || "audio/wav";
  if (lower.startsWith("text/plain")) return "text/plain; charset=utf-8";
  return "application/octet-stream";
}

async function handleProxy(
  request: Request,
  context: RouteContext
): Promise<NextResponse> {
  if (WRITE_METHODS.has(request.method)) {
    const csrfError = verifySameOrigin(request);
    if (csrfError) return csrfError;
  }

  const config = getBffConfig();
  if (!config) {
    return createErrorEnvelope(
      "PROXY_MISCONFIGURED",
      "Máy chủ giao diện chưa cấu hình đủ khóa kết nối nội bộ.",
      503
    );
  }

  const sanitized = sanitizeProxyPath((await context.params).path);
  if ("error" in sanitized) {
    return sanitized.error;
  }

  const reqUrl = new URL(request.url);
  const upstreamBase = new URL(config.internalApiUrl);
  const targetUrl = new URL(`/api/v2/${sanitized.path}`, upstreamBase);
  targetUrl.search = reqUrl.search;
  if (targetUrl.origin !== upstreamBase.origin || !targetUrl.pathname.startsWith("/api/v2/")) {
    return createErrorEnvelope("INVALID_PATH", "Đường dẫn yêu cầu không hợp lệ.", 400);
  }
  const normalizedSubpath = targetUrl.pathname.slice("/api/v2/".length);
  const verifiedSubpath = sanitizeProxyPath(normalizedSubpath.split("/").filter(Boolean));
  if ("error" in verifiedSubpath) {
    return verifiedSubpath.error;
  }

  let bodyBuffer: ArrayBuffer | undefined;
  if (WRITE_METHODS.has(request.method)) {
    const contentType = (request.headers.get("content-type") || "").toLowerCase();
    const isVoiceUpload = VOICE_UPLOAD_PATH_RE.test(normalizedSubpath) && contentType.includes("multipart/form-data");
    const maxBytes = isVoiceUpload ? MAX_VOICE_UPLOAD_BYTES : MAX_JSON_BODY_BYTES;
    const readRes = await readBoundedBody(request, maxBytes);
    if ("error" in readRes) {
      return readRes.error;
    }
    if (readRes.body.byteLength > 0) {
      bodyBuffer = readRes.body;
    }
  }

  const controller = new AbortController();
  const cancel = () => controller.abort();
  request.signal.addEventListener("abort", cancel, { once: true });
  if (request.signal.aborted) cancel();
  const timeout = setTimeout(cancel, 30_000);
  const finish = () => {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", cancel);
  };
  let upstream: Response;
  try {
    upstream = await fetch(targetUrl.toString(), {
      method: request.method,
      headers: buildUpstreamHeaders(request, config.proxyToken),
      body: bodyBuffer,
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
  } catch {
    finish();
    return createErrorEnvelope(
      "UPSTREAM_UNAVAILABLE",
      "Không thể kết nối máy chủ LUMO. Vui lòng thử lại sau ít giây.",
      502
    );
  }

  const safeContentType = resolveAllowedContentType(upstream.headers.get("content-type"));

  if (safeContentType.startsWith("audio/") || upstream.headers.has("content-range")) {
    clearTimeout(timeout);
    const bodyStream = upstream.body
      ? new ReadableStream<Uint8Array>({
          async start(streamCtrl) {
            const reader = upstream.body!.getReader();
            const onAbort = () => {
              void reader.cancel().catch(() => {});
              try { streamCtrl.close(); } catch {}
              cancel();
            };
            if (request.signal.aborted) { onAbort(); return; }
            request.signal.addEventListener("abort", onAbort, { once: true });
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                streamCtrl.enqueue(value);
              }
              streamCtrl.close();
            } catch (err) {
              try { streamCtrl.error(err); } catch {}
            } finally {
              request.signal.removeEventListener("abort", onAbort);
              request.signal.removeEventListener("abort", cancel);
            }
          },
          cancel() {
            cancel();
            request.signal.removeEventListener("abort", cancel);
          },
        })
      : null;
    const headers = new Headers({
      "content-type": safeContentType,
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
    });
    for (const key of ["content-range", "content-length", "accept-ranges"]) {
      const value = upstream.headers.get(key);
      if (value && (key !== "content-length" || !upstream.headers.has("content-encoding"))) headers.set(key, value);
    }
    const res = new NextResponse(bodyStream, { status: upstream.status, headers });
    applyUpstreamCookies(upstream, res, request);
    return res;
  }

  let rawText: string;
  try {
    rawText = await upstream.text();
  } catch {
    return createErrorEnvelope("UPSTREAM_UNAVAILABLE", "Không thể đọc phản hồi từ máy chủ LUMO.", 502);
  } finally {
    finish();
  }
  const safeBody = redactAuthBodyIfNeeded(
    normalizedSubpath,
    upstream.status,
    rawText
  );
  const res = new NextResponse([204, 205, 304].includes(upstream.status) ? null : safeBody, {
    status: upstream.status,
    headers: {
      "content-type": safeContentType,
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
    },
  });
  applyUpstreamCookies(upstream, res, request);
  if (normalizedSubpath === "auth/refresh" && upstream.status === 401 && !upstream.headers.get("set-cookie")) {
    clearAuthCookies(res, request);
  }
  return res;
}

export async function GET(request: Request, context: RouteContext) {
  return handleProxy(request, context);
}

export async function POST(request: Request, context: RouteContext) {
  return handleProxy(request, context);
}

export async function PUT(request: Request, context: RouteContext) {
  return handleProxy(request, context);
}

export async function PATCH(request: Request, context: RouteContext) {
  return handleProxy(request, context);
}

export async function DELETE(request: Request, context: RouteContext) {
  return handleProxy(request, context);
}
