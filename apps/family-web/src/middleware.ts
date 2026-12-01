import { NextResponse, type NextRequest } from "next/server";

const protectedRoots = new Set([
  "binh-an", "thiet-bi", "loi-nhan", "lich-nhac", "quet-ma",
  "gia-dinh", "tai-khoan", "admin", "orgs",
]);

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
  const scriptPolicy = process.env.NODE_ENV === "production"
    ? "'self' 'unsafe-inline'" : "'self' 'unsafe-inline' 'unsafe-eval'";
  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", [
    "default-src 'self'", `script-src ${scriptPolicy}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "media-src 'self' blob:", `connect-src ${connections.join(" ")}`,
    "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'",
  ].join("; "));
  return response;
}

export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sw.js).*)"] };
