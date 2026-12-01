import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createFamilyApiClient,
  createFamilyStore,
  type TokenStorageAdapter,
} from "@lumohub/family-shared";
import { createDefaultBleProvisioningAdapter } from "../src/lib/ble-provisioning.ts";
import { formatBandRssiVi, resolveSuggestedBandSlot } from "../src/lib/format.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith("./") &&
      !path.extname(specifier) &&
      context.parentURL?.endsWith(".ts")
    ) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const bridgeUrl = pathToFileURL(path.resolve("src/lib/ble-native-bridge.ts")).href;
const {
  createEspIdfBleBridgeStub,
  getNativeBleBridgeStatus,
  registerNativeBleProvisioningBridge,
  unregisterNativeBleProvisioningBridge,
  validateBleProvisioningAdapter,
} = (await import(bridgeUrl)) as typeof import("../src/lib/ble-native-bridge.ts");

async function run() {
  // 1. Store handles WS band.discovered + clearBandDiscovery + household isolation
  const noopStorage: TokenStorageAdapter = {
    getAccessToken: async () => null,
    getRefreshToken: async () => null,
    setTokens: async () => {},
    clearTokens: async () => {},
  };
  const api = createFamilyApiClient({
    baseUrl: "http://192.168.1.50:8000/api/v2",
    authMode: "bearer",
    tokenStorage: noopStorage,
    fetchImpl: async () => new Response("{}", { status: 200 }),
  });
  const store = createFamilyStore(api);
  store.setState({ activeHouseholdId: 1 });

  store.getState().applyWsEvent({
    type: "band.discovered",
    household_id: 2,
    hub_id: 10,
    ble_mac: "AA:BB:CC:DD:EE:99",
    suggested_slot: 1,
    rssi_dbm: -49,
    device_name: "LUMO Band Foreign",
    qr_payload: "LUMOBAND:AA:BB:CC:DD:EE:99",
  });
  assert.equal(store.getState().recentBandDiscovery, null);

  store.getState().applyWsEvent({
    type: "band.discovered",
    household_id: 1,
    hub_id: 10,
    ble_mac: "AA:BB:CC:DD:EE:01",
    suggested_slot: 2,
    rssi_dbm: -46,
    device_name: "LUMO Band v2",
    qr_payload: "LUMOBAND:AA:BB:CC:DD:EE:01",
  });
  assert.equal(store.getState().recentBandDiscovery?.ble_mac, "AA:BB:CC:DD:EE:01");
  assert.equal(store.getState().recentBandDiscovery?.rssi_dbm, -46);
  store.getState().clearBandDiscovery();
  assert.equal(store.getState().recentBandDiscovery, null);

  // 2. Formatting & slot suggestion helpers
  assert.equal(formatBandRssiVi(-48), "RSSI -48 dBm");
  assert.equal(formatBandRssiVi(null), "Tín hiệu ở gần");
  assert.equal(resolveSuggestedBandSlot(null, []), 1);
  assert.equal(resolveSuggestedBandSlot(null, [1]), 2);
  assert.equal(resolveSuggestedBandSlot(1, [1]), 2);
  assert.equal(resolveSuggestedBandSlot(2, [2]), 1);
  assert.equal(resolveSuggestedBandSlot(2, [1, 2]), 2);

  // 3. BLE native bridge validation, registration, Expo Go rejection, and cleanup
  const invalidCheck = validateBleProvisioningAdapter({ isNativeBleAvailable: () => true });
  assert.equal(invalidCheck.ok, false);
  if (!invalidCheck.ok) {
    assert.deepEqual(invalidCheck.missingMethods, ["scanLumoHubs", "provisionWifiSec1"]);
  }

  assert.throws(
    () =>
      registerNativeBleProvisioningBridge(
        {
          isNativeBleAvailable: () => true,
          scanLumoHubs: async () => [],
          provisionWifiSec1: async () => ({ connectedSsid: "Home" }),
        },
        { executionEnvironment: "storeClient", appOwnership: "expo" }
      ),
    /Expo Go/
  );

  const mockAdapter = registerNativeBleProvisioningBridge(
    {
      isNativeBleAvailable: () => true,
      scanLumoHubs: async () => [{ id: "dev-1", name: "PROV_LUMO_8F3K", rssi: -45 }],
      provisionWifiSec1: async (_id: string, input: { ssid: string }) => ({
        connectedSsid: input.ssid,
      }),
    },
    { executionEnvironment: "bare" }
  );
  assert.equal(mockAdapter.isNativeBleAvailable(), true);
  assert.equal(createDefaultBleProvisioningAdapter().isNativeBleAvailable(), true);
  assert.equal(getNativeBleBridgeStatus({ executionEnvironment: "bare" }).available, true);

  unregisterNativeBleProvisioningBridge();
  assert.equal(createDefaultBleProvisioningAdapter().isNativeBleAvailable(), false);
  assert.equal(getNativeBleBridgeStatus({ executionEnvironment: "storeClient" }).isExpoGo, true);

  const stub = createEspIdfBleBridgeStub({ appOwnership: "expo" });
  await assert.rejects(() => stub.scanLumoHubs(), /BLE_EXPO_GO_UNSUPPORTED|Expo Go/);

  // 4. EAS profiles check (zero :5000, zero legacy domain, expected profiles)
  const easText = fs.readFileSync(path.resolve("eas.json"), "utf8");
  const easJson = JSON.parse(easText) as { build: Record<string, { env?: Record<string, string> }> };
  for (const profile of ["development", "preview", "production"]) {
    assert.equal(easJson.build[profile]?.env?.APP_VARIANT, profile);
  }
  assert.equal(easText.includes(":5000"), false);
  assert.equal(easText.toLowerCase().includes("luminostech.tech"), false);

  // 5. Reverse proxy templates verification (Nginx & Caddy)
  const nginxConf = fs.readFileSync(path.resolve("../../deploy/nginx/lumohub.conf"), "utf8");
  const caddyFile = fs.readFileSync(path.resolve("../../deploy/caddy/Caddyfile"), "utf8");
  const requiredRoutes = [
    "lumo", "device", "time", "auth", "households", "elders", "hubs",
    "bands", "voice-messages", "schedules", "incidents", "push", "orgs", "admin",
  ];
  for (const [name, content] of [["nginx", nginxConf], ["caddy", caddyFile]] as const) {
    assert.ok(content.includes("127.0.0.1:3000"), `${name} missing 127.0.0.1:3000`);
    assert.ok(content.includes("127.0.0.1:8000"), `${name} missing 127.0.0.1:8000`);
    assert.ok(content.includes("X-Forwarded-Proto"), `${name} missing X-Forwarded-Proto`);
    assert.ok(content.includes("X-Forwarded-Host"), `${name} missing X-Forwarded-Host`);
    assert.ok(content.includes("X-Internal-Proxy-Token"), `${name} must strip X-Internal-Proxy-Token`);
    assert.ok(content.includes("Strict-Transport-Security"), `${name} missing HSTS`);
    assert.ok(content.includes("X-Content-Type-Options"), `${name} missing nosniff`);
    assert.ok(content.includes("camera=(), microphone=()"), `${name} must disable capture on the API host`);
    assert.ok(content.includes("camera=(self), microphone=(self)"), `${name} must preserve QR and voice capture across SPA navigation`);
    assert.equal(
      content.split("camera=(self)").length - 1,
      1,
      `${name} must expose camera=(self) only on the Family host`
    );
    assert.ok(
      name === "nginx" ? content.includes('proxy_set_header Cookie "";') : content.includes("header_up -Cookie"),
      `${name} must strip Cookie headers on direct API/WS routes`
    );
    assert.ok(content.includes("/ws/"), `${name} missing /ws/`);
    for (const seg of requiredRoutes) {
      assert.ok(content.includes(seg), `${name} missing /api/v2/${seg}`);
    }
    assert.equal(content.includes(":5000"), false, `${name} must not reference :5000`);
    assert.equal(content.toLowerCase().includes("luminostech.tech"), false, `${name} must not use legacy host`);
  }

  console.log("VERIFIED Phase 4.3 mobile near-field, EAS profiles, BLE bridge, and proxy templates PASS");
}

void run();
