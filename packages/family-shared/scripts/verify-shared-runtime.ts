import assert from "node:assert/strict";
import {
  createCookieTokenAdapter,
  createFamilyApiClient,
  createMemoryTokenAdapter,
} from "../src/index.ts";
import { runSharedWsStoreTests } from "./verify-shared-ws-store.ts";

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function testCookieSingleFlightRefresh(): Promise<void> {
  let refreshCount = 0;
  let meCall = 0;
  let expired = true;

  const client = createFamilyApiClient({
    baseUrl: "http://localhost:3000/api/v2",
    authMode: "cookie",
    tokenStorage: createCookieTokenAdapter(),
    fetchImpl: async (input, init) => {
      const url = String(input);
      assert.equal(init?.credentials, "include");
      const headers = new Headers(init?.headers);
      assert.equal(headers.has("authorization"), false);
      if (url.endsWith("/auth/refresh")) {
        refreshCount += 1;
        await new Promise((r) => setTimeout(r, 10));
        expired = false;
        return jsonRes({ authenticated: true });
      }
      if (url.endsWith("/auth/me")) {
        meCall += 1;
        if (expired) {
          return jsonRes(
            { error: { code: "UNAUTHORIZED", message: "Hết hạn", request_id: "r1" } },
            401
          );
        }
        return jsonRes({ id: 1, email: "ba@example.com", full_name: "Ba" });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  const [m1, m2] = await Promise.all([client.getMe(), client.getMe()]);
  assert.equal(m1.email, "ba@example.com");
  assert.equal(m2.id, 1);
  assert.equal(refreshCount, 1);
  assert.equal(meCall, 4);
}

async function testBearerRefreshAndMobilePush(): Promise<void> {
  const storage = createMemoryTokenAdapter();
  const captured: {
    pushBody: Record<string, unknown> | null;
    logoutBody: Record<string, unknown> | null;
  } = { pushBody: null, logoutBody: null };

  const client = createFamilyApiClient({
    baseUrl: "http://127.0.0.1:8000/api/v2",
    authMode: "bearer",
    tokenStorage: storage,
    fetchImpl: async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      assert.equal(init?.credentials, "omit");
      if (url.endsWith("/auth/login")) {
        return jsonRes({ access_token: "acc-1", refresh_token: "ref-1", token_type: "bearer" });
      }
      if (url.endsWith("/auth/me")) {
        if (headers.get("authorization") === "Bearer acc-1") {
          return jsonRes(
            { error: { code: "UNAUTHORIZED", message: "Hết hạn", request_id: "r2" } },
            401
          );
        }
        assert.equal(headers.get("authorization"), "Bearer acc-2");
        return jsonRes({ id: 2, email: "ut@example.com", full_name: "Cô Út" });
      }
      if (url.endsWith("/auth/refresh")) {
        const parsed = JSON.parse(String(init?.body)) as { refresh_token: string };
        assert.equal(parsed.refresh_token, "ref-1");
        return jsonRes({ access_token: "acc-2", refresh_token: "ref-2", token_type: "bearer" });
      }
      if (url.endsWith("/push/register-mobile") && init?.method === "POST") {
        assert.equal(headers.get("authorization"), "Bearer acc-2");
        captured.pushBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return jsonRes({ id: 9, platform: "android", token_provider: "fcm", device_name: "Pixel", is_active: true, status: "registered" });
      }
      if (url.endsWith("/auth/logout")) {
        captured.logoutBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return jsonRes({ status: "ok" });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  await client.login({ email: "ut@example.com", password: "secret", platform: "android" });
  assert.equal(await storage.getAccessToken(), "acc-1");
  const me = await client.getMe();
  assert.equal(me.id, 2);
  assert.equal(await storage.getAccessToken(), "acc-2");
  assert.equal(await storage.getRefreshToken(), "ref-2");

  const reg = await client.registerMobilePushToken({
    platform: "android",
    push_token: "fcm-tok-1",
    token_provider: "fcm",
    device_name: "Pixel",
  });
  assert.equal(reg.is_active, true);
  assert.equal(captured.pushBody?.token_provider, "fcm");

  await client.logout();
  assert.equal(captured.logoutBody?.refresh_token, "ref-2");
  assert.equal(await storage.getAccessToken(), null);
  assert.equal(await storage.getRefreshToken(), null);
}

async function testChangePasswordSkipRefresh(): Promise<void> {
  let refreshCalled = false;
  let unauthorizedCalled = false;
  const api = createFamilyApiClient({
    baseUrl: "http://localhost:3000/api/v2",
    authMode: "cookie",
    tokenStorage: createCookieTokenAdapter(),
    onUnauthorized: () => {
      unauthorizedCalled = true;
    },
    fetchImpl: async (input) => {
      if (String(input).endsWith("/auth/refresh")) refreshCalled = true;
      return jsonRes(
        { error: { code: "INVALID_PASSWORD", message: "Sai mật khẩu hiện tại", request_id: "pw1" } },
        401
      );
    },
  });
  await assert.rejects(() =>
    api.changePassword({
      current_password: "wrong-password",
      new_password: "NewPassword123!",
      revoke_other_sessions: true,
    })
  );
  assert.equal(refreshCalled, false);
  assert.equal(unauthorizedCalled, false);
}

await testCookieSingleFlightRefresh();
await testBearerRefreshAndMobilePush();
await runSharedWsStoreTests();
await testChangePasswordSkipRefresh();
console.log("VERIFIED family-shared runtime (cookie + bearer adapters, single-flight refresh, WS auth/backoff, vanilla store).");
