import { NextResponse } from "next/server";
import {
  applyUpstreamCookies,
  buildUpstreamHeaders,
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
const VOICE_UPLOAD_PATH_RE = /^households\/\d+\/voice-messages(?:\/(?:greeting|health|checkin|medicine))?$/;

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

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl.toString(), {
      method: request.method,
      headers: buildUpstreamHeaders(request, config.proxyToken),
      body: bodyBuffer,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return createErrorEnvelope(
      "UPSTREAM_UNAVAILABLE",
      "Không thể kết nối máy chủ LUMO. Vui lòng thử lại sau ít giây.",
      502
    );
  }

  const safeContentType = resolveAllowedContentType(upstream.headers.get("content-type"));

  if (safeContentType.startsWith("audio/")) {
    const audioData = await upstream.arrayBuffer();
    const res = new NextResponse(audioData, {
      status: upstream.status,
      headers: {
        "content-type": safeContentType,
        "x-content-type-options": "nosniff",
        "cache-control": "no-store",
      },
    });
    applyUpstreamCookies(upstream, res, request);
    return res;
  }

  const rawText = await upstream.text();
  const safeBody = redactAuthBodyIfNeeded(
    normalizedSubpath,
    upstream.status,
    rawText
  );
  const res = new NextResponse(safeBody, {
    status: upstream.status,
    headers: {
      "content-type": safeContentType,
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
    },
  });
  applyUpstreamCookies(upstream, res, request);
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
