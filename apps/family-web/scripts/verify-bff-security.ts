import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import ts from "typescript";

const req = createRequire(import.meta.url);
const guardPath = resolve(process.cwd(), "src/lib/server/security-guard.ts");
const source = readFileSync(guardPath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
});

const mod: { exports: Record<string, unknown> } = { exports: {} };
const fn = new Function("exports", "require", "module", "__filename", "__dirname", compiled.outputText);
fn(mod.exports, req, mod, guardPath, resolve(process.cwd(), "src/lib/server"));

const sanitizeProxyPath = mod.exports.sanitizeProxyPath as (
  rawSegments: string[] | undefined
) => { path?: string; error?: { status: number } };

for (const segs of [
  ["households", "1", "overview"],
  ["schedules", "12"],
  ["incidents", "5", "resolve"],
  ["orgs", "2", "dashboard"],
]) {
  const res = sanitizeProxyPath(segs);
  assert.ok(typeof res.path === "string" && res.path.length > 0, `Expected pass for ${segs.join("/")}`);
}

for (const segs of [
  ["lumo", "telemetry"],
  ["device", "voice-messages"],
  ["households", "..", "admin"],
  ["households", "%2e%2e", "admin"],
  ["households", "1%2fadmin"],
  ["households", "a\\b"],
  ["unknown", "route"],
]) {
  const res = sanitizeProxyPath(segs);
  assert.ok(res.error && res.error.status >= 400, `Expected rejection for ${segs.join("/")}`);
}

console.log("VERIFIED BFF sanitizeProxyPath traversal, double-decode, and prefix checks.");

const authPath = resolve(process.cwd(), "src/lib/server/bff-auth.ts");
const authCode = ts.transpileModule(readFileSync(authPath, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const authModule = { exports: {} };
new Function("exports", "require", "module", authCode.outputText)(authModule.exports, req, authModule);
const { applyUpstreamCookies, buildUpstreamHeaders, clearAuthCookies } = authModule.exports as {
  applyUpstreamCookies: (upstream: Response, target: Response, request: Request) => void;
  buildUpstreamHeaders: (request: Request, proxyToken: string) => Headers;
  clearAuthCookies: (target: Response, request: Request) => void;
};
const request = new Request("https://example.com/api/v2/auth/refresh", {
  headers: { cookie: "lumo_has_session=1; lumo_refresh_token=test-session; unrelated=test", range: "bytes=0-20" },
});
const upstreamHeaders = buildUpstreamHeaders(request, "internal-test-token");
assert.equal(upstreamHeaders.get("cookie"), "lumo_refresh_token=test-session");
assert.equal(upstreamHeaders.get("range"), "bytes=0-20");
for (const [refresh, expected] of [
  ["lumo_refresh_token=local; Max-Age=300", /^lumo_has_session=1; Max-Age=300; Path=\/; HttpOnly; SameSite=Strict/],
  ["lumo_refresh_token=; Max-Age=0", /^lumo_has_session=; Max-Age=0; Path=\/; HttpOnly; SameSite=Strict/],
] as const) {
  const target = new Response();
  const upstream = new Response(null, { headers: { "set-cookie": refresh } });
  applyUpstreamCookies(upstream, target, request);
  const cookies = target.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  assert.match(cookies[1] ?? "", expected);
}
const cleared = new Response();
clearAuthCookies(cleared, request);
assert.equal(cleared.headers.getSetCookie().filter((c) => c.includes("Max-Age=0")).length, 3);

const verifySameOrigin = mod.exports.verifySameOrigin as (req: Request) => Response | null;
const routeSource = readFileSync(resolve(process.cwd(), "src/app/api/v2/[...path]/route.ts"), "utf8");
assert.match(routeSource, /custom_\[a-z0-9\]\{4,12\}/);
const envMap = process.env as Record<string, string | undefined>;
const prevEnv = { NODE_ENV: envMap.NODE_ENV, TRUST_PROXY: envMap.TRUST_PROXY, ALLOWED_ORIGINS: envMap.ALLOWED_ORIGINS };
try {
  envMap.NODE_ENV = "production";
  envMap.TRUST_PROXY = "true";
  envMap.ALLOWED_ORIGINS = "";
  const spoofReq = new Request("https://internal.local/api/v2/auth/login", {
    method: "POST",
    headers: { origin: "https://evil.example", "x-forwarded-host": "evil.example", "x-forwarded-proto": "https" },
  });
  assert.equal(verifySameOrigin(spoofReq)?.status, 403);
} finally {
  Object.assign(envMap, prevEnv);
}
console.log("VERIFIED BFF session marker set/clear, Range forwarding, custom voice upload path, and fail-closed origin check.");

const middlewareSource = readFileSync(resolve(process.cwd(), "src/middleware.ts"), "utf8");
assert.match(middlewareSource, /requestHeaders\.set\("Content-Security-Policy",/);
assert.match(middlewareSource, /response\.headers\.set\("Content-Security-Policy",/);
console.log("VERIFIED middleware forwards Content-Security-Policy on requestHeaders and response.headers.");
