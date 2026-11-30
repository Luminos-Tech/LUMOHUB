import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  createFamilyApiClient,
  createFamilyStore,
  FamilyWsClient,
  isHubHeartbeatStale,
  LUMO_COLORS,
  parseBandQrPayload,
  parseHubQrPayload,
  type WebSocketLike,
} from "@lumohub/family-shared";
import { getApiV2BaseUrl, getWsBaseUrl } from "../src/lib/env.ts";
import {
  createSecureStoreTokenAdapter,
  type SecureKeyValueStore,
} from "../src/lib/token-storage.ts";
import {
  buildCriticalLocalNotificationContent,
  extractIncidentNotificationData,
  IOS_CRITICAL_INTERRUPTION_LEVEL,
  LUMO_CRITICAL_CHANNEL_ID,
} from "../src/lib/push-payload.ts";
import {
  BleProvisionError,
  BleSec1ProvisionInputSchema,
  createDefaultBleProvisioningAdapter,
} from "../src/lib/ble-provisioning.ts";
import {
  describeActivityTrendVi,
  formatDurationSec,
  incidentLabelVi,
  wearModeLabelVi,
} from "../src/lib/format.ts";

const require = createRequire(import.meta.url);
const tailwindConfig = require("../tailwind.config.js") as {
  theme: { extend: { colors: Record<string, string> } };
};
const contracts = JSON.parse(
  fs.readFileSync(path.resolve("../../backend/tests/fixtures/v2_contracts.json"), "utf8")
) as {
  rest: Record<string, { request?: Record<string, unknown>; response?: Record<string, unknown> }>;
  websocket: Record<string, unknown[]>;
};

async function run() {
  // 1. Tailwind token parity vs @lumohub/family-shared LUMO_COLORS
  const twColors = tailwindConfig.theme.extend.colors;
  assert.equal(twColors.bg, LUMO_COLORS.bg);
  assert.equal(twColors["bg-muted"], LUMO_COLORS.bgMuted);
  assert.equal(twColors.surface, LUMO_COLORS.surface);
  assert.equal(twColors.ink, LUMO_COLORS.text);
  assert.equal(twColors.accent, LUMO_COLORS.accent);
  assert.equal(twColors.safe, LUMO_COLORS.safe);
  assert.equal(twColors.warn, LUMO_COLORS.warn);
  assert.equal(twColors.danger, LUMO_COLORS.danger);
  assert.equal(twColors.offline, LUMO_COLORS.offline);

  // 2. Env guards reject port 5000 and legacy domains
  assert.equal(
    getApiV2BaseUrl({ EXPO_PUBLIC_API_URL: "http://192.168.1.99:5000" }),
    "http://192.168.1.50:8000/api/v2"
  );
  assert.equal(
    getWsBaseUrl({ EXPO_PUBLIC_WS_URL: "wss://api.luminostech.tech" }),
    "ws://192.168.1.50:8000"
  );
  assert.equal(
    getApiV2BaseUrl({ EXPO_PUBLIC_API_URL: "https://family.example.vn" }),
    "https://family.example.vn/api/v2"
  );

  // 3. SecureStore adapter + single-flight refresh + push/register-mobile contract
  const map = new Map<string, string>();
  const mockStore: SecureKeyValueStore = {
    getItemAsync: async (k) => map.get(k) ?? null,
    setItemAsync: async (k, v) => {
      map.set(k, v);
    },
    deleteItemAsync: async (k) => {
      map.delete(k);
    },
  };
  const tokenAdapter = createSecureStoreTokenAdapter(mockStore);
  let refreshCalls = 0;
  let accessTokenSeq = 1;
  let unauthorizedCount = 0;

  const fetchMock: typeof fetch = async (input, init) => {
    const url = String(input);
    const bodyText = typeof init?.body === "string" ? init.body : "";
    const headers = (init?.headers ?? {}) as Record<string, string>;

    if (url.endsWith("/auth/login")) {
      return new Response(
        JSON.stringify({
          access_token: "acc-1",
          refresh_token: "ref-1",
          token_type: "bearer",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (url.endsWith("/auth/refresh")) {
      refreshCalls += 1;
      const parsed = JSON.parse(bodyText) as { refresh_token?: string };
      if (parsed.refresh_token === "ref-reused") {
        return new Response(
          JSON.stringify({
            error: {
              code: "REFRESH_TOKEN_REUSE",
              message: "Phiên đã bị thu hồi.",
              request_id: "req_1",
            },
          }),
          { status: 401, headers: { "content-type": "application/json" } }
        );
      }
      accessTokenSeq += 1;
      return new Response(
        JSON.stringify({
          access_token: `acc-${accessTokenSeq}`,
          refresh_token: `ref-${accessTokenSeq}`,
          token_type: "bearer",
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (url.endsWith("/auth/me")) {
      if (headers.authorization === "Bearer acc-1") {
        return new Response("{}", { status: 401 });
      }
      return new Response(
        JSON.stringify({ id: 1, email: "ba@example.com", full_name: "Ba" }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (url.endsWith("/push/register-mobile")) {
      const expected = contracts.rest["POST /api/v2/push/register-mobile"]?.response;
      assert.ok(expected);
      return new Response(JSON.stringify(expected), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("{}", { status: 404 });
  };

  const api = createFamilyApiClient({
    baseUrl: "http://192.168.1.50:8000/api/v2",
    authMode: "bearer",
    tokenStorage: tokenAdapter,
    fetchImpl: fetchMock,
    onUnauthorized: () => {
      unauthorizedCount += 1;
    },
  });

  await api.login({ email: "ba@example.com", password: "secret", platform: "android" });
  assert.equal(await tokenAdapter.getAccessToken(), "acc-1");
  assert.equal(await tokenAdapter.getRefreshToken(), "ref-1");

  const [me1, me2] = await Promise.all([api.getMe(), api.getMe()]);
  assert.equal(me1.full_name, "Ba");
  assert.equal(me2.email, "ba@example.com");
  assert.equal(refreshCalls, 1, "Single-flight refresh must coalesce concurrent 401s");
  assert.equal(await tokenAdapter.getAccessToken(), "acc-2");

  const reg = await api.registerMobilePushToken({
    platform: "android",
    push_token: "fcm-token-example",
    token_provider: "fcm",
    device_name: "Pixel 8",
  });
  assert.equal(reg.status, "registered");

  await tokenAdapter.setTokens({ accessToken: "acc-1", refreshToken: "ref-reused" });
  await assert.rejects(() => api.getMe());
  assert.equal(unauthorizedCount, 1);
  assert.equal(await tokenAdapter.getAccessToken(), null);

  // 4. WebSocket first-frame auth without query string
  let openedUrl = "";
  const sentFrames: string[] = [];
  const fakeWs: WebSocketLike = {
    readyState: 1,
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send: (d) => sentFrames.push(d),
    close: () => {},
  };
  const wsClient = new FamilyWsClient({
    wsBaseUrl: "ws://192.168.1.50:8000",
    ticketProvider: { getWsTicket: async () => ({ ticket: "tk_123", expires_in: 30 }) },
    networkAdapter: { isOnline: () => true, subscribe: () => () => {} },
    webSocketFactory: (url) => {
      openedUrl = url;
      setTimeout(() => {
        fakeWs.onopen?.({});
        fakeWs.onmessage?.({ data: JSON.stringify({ type: "ready" }) });
      }, 5);
      return fakeWs;
    },
    onMessage: () => {},
    onStateChange: () => {},
  });
  wsClient.start();
  await new Promise((r) => setTimeout(r, 30));
  wsClient.stop();
  assert.equal(openedUrl, "ws://192.168.1.50:8000/ws/family");
  assert.deepEqual(JSON.parse(sentFrames[0] ?? "{}"), { type: "auth", ticket: "tk_123" });

  // 5. Store WS event updates & heartbeat offline threshold (> 300s)
  const store = createFamilyStore(api);
  const overviewFixture = contracts.rest["GET /api/v2/households/{id}/overview"]?.response;
  assert.ok(overviewFixture);
  store.setState({
    activeHouseholdId: 1,
    overview: overviewFixture as never,
  });
  store.getState().applyWsEvent({
    type: "telemetry.updated",
    household_id: 1,
    hub: {
      id: 10,
      serial_code: "LH2-8F3K9A2B",
      is_online: true,
      connection_type: "wifi",
      is_charging_ac: false,
      battery_pct: 80,
      mic_muted_hw: true,
      last_heartbeat_at: new Date().toISOString(),
    },
    bands: [],
  });
  assert.equal(store.getState().overview?.hub?.mic_muted_hw, true);
  assert.equal(isHubHeartbeatStale(new Date(Date.now() - 301_000).toISOString()), true);
  assert.equal(isHubHeartbeatStale(new Date(Date.now() - 60_000).toISOString()), false);

  // 6. Push channels & BLE Security 1 validation + honest default fallback
  assert.equal(LUMO_CRITICAL_CHANNEL_ID, "lumo_critical");
  assert.equal(IOS_CRITICAL_INTERRUPTION_LEVEL, "timeSensitive");
  const localContent = buildCriticalLocalNotificationContent("SOS", "Body", { incident_id: 1 });
  assert.equal(localContent.interruptionLevel, "timeSensitive");
  const parsedPush = extractIncidentNotificationData({
    incident_id: "11",
    household_id: "1",
    incident_type: "critical_fall",
    severity: "critical",
    status: "open",
    occurred_at: "2026-11-29T08:00:00+07:00",
  });
  assert.equal(parsedPush?.incident_id, 11);

  const bleInputOk = BleSec1ProvisionInputSchema.safeParse({
    serial_code: "LH2-8F3K9A2B",
    claim_pin: "7X9P2M4Q",
    ssid: "NhaBaMe_24G",
    password: "password123",
  });
  assert.equal(bleInputOk.success, true);
  const bleDefault = createDefaultBleProvisioningAdapter();
  assert.equal(bleDefault.isNativeBleAvailable(), false);
  await assert.rejects(
    () => bleDefault.provisionWifiSec1("dev1", bleInputOk.data!),
    (e: unknown) => e instanceof BleProvisionError && e.code === "BLE_NATIVE_BRIDGE_REQUIRED"
  );

  // 7. QR parsers & formatting helpers
  assert.deepEqual(parseHubQrPayload("LUMO2:LH2-8F3K9A2B:7X9P2M4Q"), {
    serial_code: "LH2-8F3K9A2B",
    claim_pin: "7X9P2M4Q",
  });
  assert.equal(parseBandQrPayload("LUMOBAND:aa:bb:cc:dd:ee:01"), "AA:BB:CC:DD:EE:01");
  assert.equal(formatDurationSec(15000), "00:15");
  assert.equal(wearModeLabelVi("chest_pendant"), "Dây chuyền đeo cổ");
  assert.ok(incidentLabelVi("critical_fall").includes("té ngã"));
  assert.ok(describeActivityTrendVi(40, 2000).length > 5);

  console.log("VERIFIED apps/family-mobile core, tokens, auth, WS, push, and BLE Sec1 contracts PASS");
}

void run();
