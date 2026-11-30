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
