import { NextResponse, type NextRequest } from "next/server";

const protectedRoots = new Set([
  "binh-an", "thiet-bi", "loi-nhan", "lich-nhac", "quet-ma",
  "gia-dinh", "tai-khoan", "admin", "orgs",
]);

function createCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

export function middleware(request: NextRequest) {
  const root = request.nextUrl.pathname.split("/")[1];
  const hasSession = request.cookies.get("lumo_has_session")?.value === "1"
    || Boolean(request.cookies.get("lumo_access_token")?.value);
  if (protectedRoots.has(root) && !hasSession) {
    return NextResponse.redirect(new URL("/dang-nhap", request.url));
  }

  const connections = ["'self'"];
  const configured = process.env.WS_PUBLIC_URL || process.env.NEXT_PUBLIC_WS_URL;
  if (configured) {
    try {
      const ws = new URL(configured);
      if (ws.protocol === "wss:" || (process.env.NODE_ENV !== "production" && ws.protocol === "ws:")) {
        connections.push(ws.origin);
      }
    } catch {
      // The same-origin connection remains available.
    }
  } else if (process.env.NODE_ENV !== "production" && /^[a-z0-9.:[\]-]+$/i.test(request.nextUrl.hostname)) {
    connections.push(`ws://${request.nextUrl.hostname}:8000`);
  }

  const nonce = createCspNonce();
  const isProd = process.env.NODE_ENV === "production";
  const scriptPolicy = isProd
    ? `'self' 'nonce-${nonce}' 'strict-dynamic'`
    : `'self' 'nonce-${nonce}' 'unsafe-inline' 'unsafe-eval'`;
  const directives = [
    "default-src 'self'",
    `script-src ${scriptPolicy}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    `connect-src ${connections.join(" ")}`,
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
  ];
  if (isProd) {
    directives.push("upgrade-insecure-requests");
  }
  const csp = directives.join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  const proto = request.headers.get("x-forwarded-proto") || request.nextUrl.protocol.replace(":", "");
  if (isProd && proto === "https") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return response;
}

export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sw.js).*)"] };
