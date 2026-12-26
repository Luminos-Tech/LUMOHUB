import assert from "node:assert/strict";
import {
  BACKOFF_STEPS_MS,
  FamilyWsClient,
  VoiceSlotSchema,
  computeReconnectDelayMs,
  createCookieTokenAdapter,
  createFamilyApiClient,
  createFamilyStore,
  formatInviteQrPayload,
  formatBirthDateVi,
  getHubScheduleStatus,
  getTurningAge,
  isBirthdayOnDate,
  isCustomVoiceSlot,
  parseInviteQrPayload,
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
  assert.equal(formatInviteQrPayload("123456"), "LUMOINVITE:123456");
  assert.equal(parseInviteQrPayload(formatInviteQrPayload("123456")), "123456");
  assert.equal(parseInviteQrPayload("123456"), null);
  store.getState().reset();
  assert.equal(store.getState().user, null);
}

async function testColdStartPushBootstrapRace(): Promise<void> {
  let resolveHh!: (res: Response) => void;
  const api = createFamilyApiClient({
    baseUrl: "http://127.0.0.1:8000/api/v2",
    authMode: "cookie",
    fetchImpl: (input) => {
      const url = String(input);
      if (url.endsWith("/auth/me")) return Promise.resolve(jsonRes({ id: 1, email: "ba@example.com", full_name: "Ba" }));
      if (url.endsWith("/households")) return new Promise<Response>((r) => { resolveHh = r; });
      if (url.includes("/overview")) {
        const hid = url.includes("/households/9/") ? 9 : 5;
        return Promise.resolve(jsonRes({
          household: { id: hid, name: `Nhà ${hid}`, timezone: "Asia/Ho_Chi_Minh" },
          hero_state: "PENDING_CHECKIN", active_incident: null, today_checkin: null, hub: null, bands: [], quick_voices: [],
        }));
      }
      if (url.endsWith("/elders")) {
        return url.includes("/households/9/")
          ? Promise.resolve(jsonRes([], 403))
          : Promise.resolve(jsonRes([{ id: 1, household_id: 5, display_name: "Bà", mobility_group: "normal", birth_date: null }]));
      }
      return Promise.resolve(jsonRes([]));
    },
  });
  const store = createFamilyStore(api);
  const bootPromise = store.getState().bootstrap();
  await new Promise((r) => setTimeout(r, 10));
  const pushPromise = store.getState().setActiveHousehold(9);
  resolveHh(jsonRes([
    { id: 5, name: "Nhà 5", timezone: "Asia/Ho_Chi_Minh" },
    { id: 9, name: "Nhà 9", timezone: "Asia/Ho_Chi_Minh" },
  ]));
  await Promise.all([bootPromise, pushPromise]);
  assert.equal(store.getState().loadingBootstrap, false);
  assert.equal(store.getState().activeHouseholdId, 9);
  assert.equal(store.getState().elders.length, 0);
}

export async function runSharedWsStoreTests(): Promise<void> {
  await testWsFirstFrameAndBackoff();
  await testSharedStoreEvents();
  await testColdStartPushBootstrapRace();
}
