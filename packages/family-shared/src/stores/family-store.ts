import { createStore, type StoreApi } from "zustand/vanilla";
import type { FamilyApiClient } from "../api/client.ts";
import { ApiError } from "../api/http.ts";
import type { AuthMe } from "../schemas/auth.ts";
import type { ScheduleRead, VoiceRead } from "../schemas/care.ts";
import type { ElderRead, HouseholdRead, OverviewResponse } from "../schemas/household.ts";
import type { IncidentRead } from "../schemas/incident.ts";
import type { WsBandDiscoveredEvent, WsFamilyServerMessage } from "../types/ws.ts";
import type { WsConnectionState } from "../ws/family-ws-client.ts";

export interface FamilyState {
  user: AuthMe | null;
  households: HouseholdRead[];
  activeHouseholdId: number | null;
  overview: OverviewResponse | null;
  elders: ElderRead[];
  voices: VoiceRead[];
  schedules: ScheduleRead[];
  incidents: IncidentRead[];
  recentBandDiscovery: WsBandDiscoveredEvent | null;
  wsState: WsConnectionState;
  isOnlineBrowser: boolean;
  lastSyncedAt: string | null;
  loadingBootstrap: boolean;
  loadingOverview: boolean;
  errorMessage: string | null;
  sliceError: string | null;

  setWsState: (state: WsConnectionState) => void;
  setBrowserOnline: (online: boolean) => void;
  setUser: (user: AuthMe) => void;
  clearBandDiscovery: () => void;
  setActiveHousehold: (householdId: number) => Promise<void>;
  bootstrap: (preferredHouseholdId?: number | null) => Promise<void>;
  refreshOverview: () => Promise<void>;
  refreshVoices: () => Promise<void>;
  refreshSchedules: () => Promise<void>;
  refreshElders: () => Promise<void>;
  refreshIncidents: () => Promise<void>;
  applyWsEvent: (event: WsFamilyServerMessage) => void;
  reset: () => void;
}

export type FamilyStoreApi = StoreApi<FamilyState>;

export function createFamilyStore(api: FamilyApiClient): FamilyStoreApi {
  let bootstrapSeq = 0;
  let householdSeq = 0;
  let overviewSeq = 0;
  let pendingBootstrapHouseholdId: number | null = null;

  const emptyHouseholdSlices = {
    overview: null,
    elders: [] as ElderRead[],
    voices: [] as VoiceRead[],
    schedules: [] as ScheduleRead[],
    incidents: [] as IncidentRead[],
    recentBandDiscovery: null,
    sliceError: null as string | null,
  };

  const refreshHouseholdSlices = async (getState: () => FamilyState) => {
    await Promise.all([
      getState().refreshOverview(),
      getState().refreshVoices(),
      getState().refreshSchedules(),
      getState().refreshElders(),
      getState().refreshIncidents(),
    ]);
  };

  return createStore<FamilyState>((set, get) => ({
    user: null,
    households: [],
    activeHouseholdId: null,
    ...emptyHouseholdSlices,
    wsState: "connecting",
    isOnlineBrowser: true,
    lastSyncedAt: null,
    loadingBootstrap: true,
    loadingOverview: false,
    errorMessage: null,

    setWsState: (wsState) => set({ wsState }),
    setBrowserOnline: (isOnlineBrowser) => set({ isOnlineBrowser }),
    setUser: (user) => set({ user }),
    clearBandDiscovery: () => set({ recentBandDiscovery: null }),

    bootstrap: async (preferredHouseholdId = null) => {
      const bootSeq = ++bootstrapSeq;
      pendingBootstrapHouseholdId = preferredHouseholdId;
      set({ loadingBootstrap: true, errorMessage: null });
      try {
        const [user, households] = await Promise.all([api.getMe(), api.listHouseholds()]);
        if (bootSeq !== bootstrapSeq) return;
        const requestedId = pendingBootstrapHouseholdId ?? preferredHouseholdId ?? get().activeHouseholdId;
        pendingBootstrapHouseholdId = null;
        const activeId =
          (requestedId != null ? households.find((h) => h.id === requestedId)?.id : undefined) ??
          households[0]?.id ??
          null;
        ++householdSeq;
        set({
          user,
          households,
          activeHouseholdId: activeId,
          loadingBootstrap: false,
          ...emptyHouseholdSlices,
        });
        if (activeId !== null) await refreshHouseholdSlices(get);
      } catch (err) {
        if (bootSeq !== bootstrapSeq) return;
        const msg = err instanceof ApiError ? err.message : "Không thể tải dữ liệu gia đình. Vui lòng thử lại.";
        set({ loadingBootstrap: false, errorMessage: msg });
      }
    },

    setActiveHousehold: async (householdId) => {
      ++householdSeq;
      ++overviewSeq;
      if (get().loadingBootstrap) pendingBootstrapHouseholdId = householdId;
      set({
        activeHouseholdId: householdId,
        ...emptyHouseholdSlices,
        loadingOverview: false,
        errorMessage: null,
      });
      await refreshHouseholdSlices(get);
    },

    refreshOverview: async () => {
      const id = get().activeHouseholdId;
      if (id === null) return;
      const reqSeq = ++overviewSeq;
      set({ loadingOverview: true, errorMessage: null });
      try {
        const overview = await api.getOverview(id);
        if (reqSeq !== overviewSeq || get().activeHouseholdId !== id) return;
        set({
          overview,
          loadingOverview: false,
          lastSyncedAt: new Date().toISOString(),
        });
      } catch (err) {
        if (reqSeq !== overviewSeq || get().activeHouseholdId !== id) return;
        const msg =
          err instanceof ApiError
            ? err.message
            : "Không thể cập nhật trạng thái ngôi nhà.";
        set({ loadingOverview: false, errorMessage: msg });
      }
    },

    refreshVoices: async () => {
      const id = get().activeHouseholdId;
      if (id === null) return;
      const reqSeq = householdSeq;
      try {
        const voices = await api.listVoices(id);
        if (reqSeq !== householdSeq || get().activeHouseholdId !== id) return;
        set({ voices, sliceError: null });
      } catch {
        if (reqSeq !== householdSeq || get().activeHouseholdId !== id) return;
        set({ sliceError: "Không thể đồng bộ một phần dữ liệu gia đình." });
      }
    },

    refreshSchedules: async () => {
      const id = get().activeHouseholdId;
      if (id === null) return;
      const reqSeq = householdSeq;
      try {
        const schedules = await api.listSchedules(id);
        if (reqSeq !== householdSeq || get().activeHouseholdId !== id) return;
        set({ schedules, sliceError: null });
      } catch {
        if (reqSeq !== householdSeq || get().activeHouseholdId !== id) return;
        set({ sliceError: "Không thể đồng bộ một phần dữ liệu gia đình." });
      }
    },

    refreshElders: async () => {
      const id = get().activeHouseholdId;
      if (id === null) return;
      const reqSeq = householdSeq;
      try {
        const elders = await api.listElders(id);
        if (reqSeq !== householdSeq || get().activeHouseholdId !== id) return;
        set({ elders, sliceError: null });
      } catch {
        if (reqSeq !== householdSeq || get().activeHouseholdId !== id) return;
        set({ sliceError: "Không thể đồng bộ một phần dữ liệu gia đình." });
      }
    },

    refreshIncidents: async () => {
      const id = get().activeHouseholdId;
      if (id === null) return;
      const reqSeq = householdSeq;
      try {
        const incidents = await api.listIncidents(id);
        if (reqSeq !== householdSeq || get().activeHouseholdId !== id) return;
        set({ incidents, sliceError: null });
      } catch {
        if (reqSeq !== householdSeq || get().activeHouseholdId !== id) return;
        set({ sliceError: "Không thể đồng bộ một phần dữ liệu gia đình." });
      }
    },

    applyWsEvent: (event) => {
      const { activeHouseholdId, overview } = get();
      if (!("household_id" in event) || event.household_id !== activeHouseholdId) {
        return;
      }
      const nowIso = new Date().toISOString();

      if (event.type === "telemetry.updated" && overview) {
        ++overviewSeq;
        const nextHero = overview.active_incident
          ? overview.active_incident.status === "checking"
            ? "CHECKING_BY_MEMBER"
            : "CRITICAL_ALERT"
          : !event.hub.is_online
            ? "HUB_OFFLINE"
            : overview.today_checkin
              ? "SAFE_CHECKED_IN"
              : "PENDING_CHECKIN";
        set({
          overview: { ...overview, hub: event.hub, bands: event.bands, hero_state: nextHero },
          loadingOverview: false,
          lastSyncedAt: nowIso,
        });
        return;
      }
      if (event.type === "checkin.recorded" && overview) {
        ++overviewSeq;
        const nextHero = !overview.active_incident && overview.hub?.is_online
          ? "SAFE_CHECKED_IN" : overview.hero_state;
        set({
          overview: {
            ...overview,
            today_checkin: event.checkin,
            hero_state: nextHero,
          },
          loadingOverview: false,
          lastSyncedAt: nowIso,
        });
        return;
      }
      if (
        event.type === "incident.triggered" ||
        event.type === "incident.checking" ||
        event.type === "incident.resolved"
      ) {
        void get().refreshOverview();
        void get().refreshIncidents();
        return;
      }
      if (event.type === "voice.synced") {
        void get().refreshVoices();
        void get().refreshOverview();
        return;
      }
      if (event.type === "band.discovered") {
        set({ recentBandDiscovery: event, lastSyncedAt: nowIso });
      }
    },

    reset: () => {
      ++bootstrapSeq;
      ++householdSeq;
      ++overviewSeq;
      pendingBootstrapHouseholdId = null;
      set({
        user: null,
        households: [],
        activeHouseholdId: null,
        ...emptyHouseholdSlices,
        wsState: "offline",
        lastSyncedAt: null,
        loadingBootstrap: false,
        loadingOverview: false,
        errorMessage: null,
      });
    },
  }));
}
