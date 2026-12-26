import { NextResponse } from "next/server";

const DEFAULT_INTERNAL_API_URL = "http://127.0.0.1:8000";
const ALLOWED_COOKIE_NAMES = new Set(["lumo_access_token", "lumo_refresh_token"]);
const SESSION_FLAG = "lumo_has_session";
const TOKEN_REDACT_PATHS = new Set(["auth/login", "auth/register", "auth/refresh"]);

export interface BffServerConfig {
  internalApiUrl: string;
  proxyToken: string;
}

export function getBffConfig(): BffServerConfig | null {
  const internalApiUrl = (
    process.env.INTERNAL_API_URL || DEFAULT_INTERNAL_API_URL
  ).replace(/\/+$/, "");
  const proxyToken = (process.env.INTERNAL_PROXY_TOKEN || "").trim();
  if (proxyToken.length < 32) {
    return null;
  }
  return { internalApiUrl, proxyToken };
}

function filterSessionCookies(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const kept: string[] = [];
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    if (ALLOWED_COOKIE_NAMES.has(name)) {
      kept.push(part.trim());
    }
  }
  return kept.length > 0 ? kept.join("; ") : null;
}

export function buildUpstreamHeaders(
  request: Request,
  proxyToken: string
): Headers {
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    headers.set("content-type", contentType);
  }
  const accept = request.headers.get("accept");
  if (accept) {
    headers.set("accept", accept);
  }
  const range = request.headers.get("range");
  if (range) headers.set("range", range);
  const filteredCookie = filterSessionCookies(request.headers.get("cookie"));
  if (filteredCookie) {
    headers.set("cookie", filteredCookie);
  }
  const trustProxy = process.env.TRUST_PROXY === "true";
  if (trustProxy) {
    const forwardedFor = request.headers.get("x-forwarded-for");
    if (forwardedFor) {
      headers.set("x-forwarded-for", forwardedFor);
    }
  }
  // Always overwrite with server-held shared secret; never trust client header
  headers.set("x-internal-proxy-token", proxyToken);
  return headers;
}

function shouldUseSecureCookie(request: Request): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.TRUST_PROXY === "true") {
    const proto = request.headers.get("x-forwarded-proto");
    if (proto) return proto.split(",")[0]?.trim() === "https";
  }
  return request.url.startsWith("https://");
}

function enforceStrictCookieFlags(rawCookie: string, isSecure: boolean): string {
  const segments = rawCookie.split(";").map((s) => s.trim()).filter(Boolean);
  const nameVal = segments[0];
  if (!nameVal) return rawCookie;
  const cookieName = nameVal.split("=")[0]?.trim();
  const cookiePath = cookieName === "lumo_refresh_token" ? "/api/v2/auth" : "/";
  const rest = segments.slice(1).filter((seg) => {
    const lower = seg.toLowerCase();
    return (
      lower !== "httponly" &&
      !lower.startsWith("samesite=") &&
      lower !== "secure" &&
      !lower.startsWith("path=")
    );
  });
  rest.push(`Path=${cookiePath}`, "HttpOnly", "SameSite=Strict");
  if (isSecure) {
    rest.push("Secure");
  }
  return [nameVal, ...rest].join("; ");
}

function getUpstreamSetCookies(upstream: Response): string[] {
  const headersWithMethod = upstream.headers as Headers & {
    getSetCookie?: () => string[];
  };
  if (typeof headersWithMethod.getSetCookie === "function") {
    return headersWithMethod.getSetCookie();
  }
  const single = upstream.headers.get("set-cookie");
  return single ? [single] : [];
}

export function clearAuthCookies(target: NextResponse, request: Request): void {
  const isSecure = shouldUseSecureCookie(request);
  for (const name of ["lumo_access_token", "lumo_refresh_token", SESSION_FLAG]) {
    target.headers.append("set-cookie", enforceStrictCookieFlags(`${name}=; Max-Age=0`, isSecure));
  }
}

export function applyUpstreamCookies(
  upstream: Response,
  target: NextResponse,
  request: Request
): void {
  const isSecure = shouldUseSecureCookie(request);
  for (const cookie of getUpstreamSetCookies(upstream)) {
    const name = cookie.slice(0, cookie.indexOf("="));
    if (!ALLOWED_COOKIE_NAMES.has(name)) continue;
    target.headers.append("set-cookie", enforceStrictCookieFlags(cookie, isSecure));
    if (name === "lumo_refresh_token") {
      const expired = /^lumo_refresh_token=\s*(?:;|$)/.test(cookie) || /;\s*max-age=0(?:;|$)/i.test(cookie);
      const maxAge = /;\s*max-age=(\d+)(?:;|$)/i.exec(cookie)?.[1];
      const flag = expired ? `${SESSION_FLAG}=; Max-Age=0` : `${SESSION_FLAG}=1${maxAge ? `; Max-Age=${maxAge}` : ""}`;
      target.headers.append("set-cookie", enforceStrictCookieFlags(flag, isSecure));
    }
  }
}

export function redactAuthBodyIfNeeded(
  proxyPath: string,
  status: number,
  rawText: string
): string {
  if (!TOKEN_REDACT_PATHS.has(proxyPath) || status < 200 || status >= 300) {
    return rawText;
  }
  return JSON.stringify({ authenticated: true });
}
