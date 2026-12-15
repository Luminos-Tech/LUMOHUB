import assert from "node:assert/strict";
import {
  BACKOFF_STEPS_MS,
  FamilyWsClient,
  VoiceSlotSchema,
  computeReconnectDelayMs,
  createCookieTokenAdapter,
  createFamilyApiClient,
  createFamilyStore,
  createMemoryTokenAdapter,
  formatBirthDateVi,
  getHubScheduleStatus,
  getTurningAge,
  isBirthdayOnDate,
  isCustomVoiceSlot,
  scheduleAppliesOnDate,
  selectNextSchedule,
  wasScheduleTriggeredOnDate,
  type WebSocketLike,
  type WsConnectionState,
} from "../src/index.ts";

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

async function testWsFirstFrameAndBackoff(): Promise<void> {
  assert.equal(computeReconnectDelayMs(0, () => 0.5), BACKOFF_STEPS_MS[0] + 300);
  assert.equal(computeReconnectDelayMs(10, () => 0), 30000);

  const sent: string[] = [];
  const states: WsConnectionState[] = [];
  let openedUrl = "";
  let fakeSocket: WebSocketLike | null = null;

  const wsClient = new FamilyWsClient({
    wsBaseUrl: "ws://127.0.0.1:8000",
    ticketProvider: {
      getWsTicket: async () => ({ ticket: "one-time-ticket", expires_in: 30 }),
    },
    webSocketFactory: (url) => {
      openedUrl = url;
      fakeSocket = {
        readyState: 1,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send: (data) => sent.push(data),
        close: () => {},
      };
      return fakeSocket;
    },
    onMessage: () => {},
    onStateChange: (s) => states.push(s),
  });

  wsClient.start();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(openedUrl, "ws://127.0.0.1:8000/ws/family");
  assert.equal(openedUrl.includes("ticket="), false);
  const sock = fakeSocket as WebSocketLike | null;
  assert.ok(sock);
  sock.onopen?.({});
  assert.deepEqual(JSON.parse(sent[0] ?? "{}"), { type: "auth", ticket: "one-time-ticket" });
  sock.onmessage?.({ data: JSON.stringify({ type: "ready" }) });
  sock.onmessage?.({ data: JSON.stringify({ type: "ping" }) });
  assert.deepEqual(JSON.parse(sent[1] ?? "{}"), { type: "pong" });
  assert.equal(states.includes("connected"), true);
  wsClient.reconnectNow();
  await new Promise((r) => setTimeout(r, 10));
  wsClient.stop();

  assert.equal(VoiceSlotSchema.safeParse("custom_ab12cd34").success, true);
  assert.equal(isCustomVoiceSlot("custom_ab12cd34"), true);
  assert.equal(isCustomVoiceSlot("greeting"), false);
  const oneOff = {
    id: 1,
    schedule_type: "medicine" as const,
    title: "Khám định kỳ",
    time_of_day: "09:00",
    days_mask: 127,
    scheduled_date: "2026-12-20",
    completed_date: null,
    voice_message_id: null,
    tts_text: null,
    is_enabled: true,
    last_triggered_at: null,
  };
  assert.equal(scheduleAppliesOnDate(oneOff, "2026-12-20"), true);
  assert.equal(scheduleAppliesOnDate(oneOff, "2026-12-19"), false);
  assert.equal(selectNextSchedule([oneOff], "Asia/Ho_Chi_Minh", Date.parse("2026-12-15T10:00:00+07:00"))?.id, 1);
  assert.equal(getHubScheduleStatus(oneOff, "2026-12-15", "2026-12-15", "08:30", "Asia/Ho_Chi_Minh"), "upcoming");
  assert.equal(getHubScheduleStatus(oneOff, "2026-12-15", "2026-12-15", "09:15", "Asia/Ho_Chi_Minh"), "missed");
  const doneItem = { ...oneOff, last_triggered_at: "2026-12-15T09:00:10+07:00" };
  assert.equal(wasScheduleTriggeredOnDate(doneItem, "2026-12-15", "Asia/Ho_Chi_Minh"), true);
  assert.equal(getHubScheduleStatus(doneItem, "2026-12-15", "2026-12-15", "09:15", "Asia/Ho_Chi_Minh"), "done");
  assert.equal(isBirthdayOnDate("1956-02-29", "2026-02-28"), true);
  assert.equal(isBirthdayOnDate("1956-02-29", "2024-02-29"), true);
  assert.equal(getTurningAge("1956-05-12", "2026-05-12"), 70);
  assert.equal(formatBirthDateVi("1956-05-12"), "12/05/1956");
}

async function testSharedStoreEvents(): Promise<void> {
  let incidentsCalled = false;
  const api = createFamilyApiClient({
    baseUrl: "http://127.0.0.1:8000/api/v2",
    authMode: "cookie",
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.endsWith("/incidents")) { incidentsCalled = true; return jsonRes([]); }
      if (url.endsWith("/auth/me")) return jsonRes({ id: 1, email: "ba@example.com", full_name: "Ba" });
      if (url.endsWith("/households")) return jsonRes([{ id: 5, name: "Nhà Ba Mẹ", timezone: "Asia/Ho_Chi_Minh" }]);
      if (url.endsWith("/households/5/overview")) {
        return jsonRes({
          household: { id: 5, name: "Nhà Ba Mẹ", timezone: "Asia/Ho_Chi_Minh" },
          hero_state: "PENDING_CHECKIN", active_incident: null, today_checkin: null, hub: null, bands: [], quick_voices: [],
        });
      }
      if (url.endsWith("/push/vapid-public-key")) return jsonRes({ public_key: "BEl62iUYg...", enabled: true });
      if (url.endsWith("/admin/overview")) {
        return jsonRes({
          users_total: 2, active_users: 2, households_total: 1, hubs_total: 1, hubs_online: 1,
          hubs_offline: 0, bands_total: 1, open_incidents: 0, checking_incidents: 0, recent_audit_logs: [],
        });
      }
      if (url.endsWith("/orgs")) {
        return jsonRes([{
          id: 1, name: "An Tâm", slug: "an-tam", org_type: "nursing_home", timezone: "Asia/Ho_Chi_Minh",
          ios_critical_alerts_enabled: false, is_active: true, my_role: "org_admin",
        }]);
      }
      return jsonRes([]);
    },
  });
  const store = createFamilyStore(api);
  await store.getState().bootstrap();
  assert.equal(incidentsCalled, true);
  assert.equal(store.getState().activeHouseholdId, 5);
  store.getState().applyWsEvent({
    type: "checkin.recorded",
    household_id: 5,
    checkin: {
      date: "2026-11-29",
      first_checkin_at: "2026-11-29T07:30:00+07:00",
      source: "hub_button",
      week_dots: [{ date: "2026-11-29", checked_in: true }],
    },
  });
  assert.equal(store.getState().overview?.hero_state, "PENDING_CHECKIN");
  assert.equal(store.getState().overview?.today_checkin?.source, "hub_button");
  store.getState().applyWsEvent({
    type: "band.discovered",
    household_id: 5,
    hub_id: 10,
    ble_mac: "AA:BB:CC:DD:EE:02",
    suggested_slot: 2,
    rssi_dbm: -48,
    device_name: "LUMO Band v2",
    qr_payload: "LUMOBAND:AA:BB:CC:DD:EE:02",
  });
  assert.equal(store.getState().recentBandDiscovery?.ble_mac, "AA:BB:CC:DD:EE:02");
  store.getState().clearBandDiscovery();
  assert.equal(store.getState().recentBandDiscovery, null);
  const vapid = await api.getVapidPublicKey();
  assert.equal(vapid.enabled, true);
  const admOv = await api.getAdminOverview();
  assert.equal(admOv.hubs_online, 1);
  const orgs = await api.listOrgs();
  assert.equal(orgs[0]?.slug, "an-tam");
  store.getState().reset();
  assert.equal(store.getState().user, null);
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
await testWsFirstFrameAndBackoff();
await testSharedStoreEvents();
await testChangePasswordSkipRefresh();
console.log("VERIFIED family-shared runtime (cookie + bearer adapters, single-flight refresh, WS auth/backoff, vanilla store).");
