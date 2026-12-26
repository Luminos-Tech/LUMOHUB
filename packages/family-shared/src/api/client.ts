import { z } from "zod";
import type { VoiceUploadFile } from "../adapters.ts";
import {
  AuthMeSchema,
  BffSessionResultSchema,
  PasswordChangeResponseSchema,
  SessionItemSchema,
  TokensResponseSchema,
  WsTicketResponseSchema,
  type AuthMe,
  type AuthResult,
  type LoginRequest,
  type PasswordChangeRequest,
  type PasswordChangeResponse,
  type ProfileUpdate,
  type RegisterRequest,
  type SessionItem,
  type WsTicketResponse,
} from "../schemas/auth.ts";
import {
  MobileTokenReadSchema,
  ScheduleReadSchema,
  VoiceReadSchema,
  type MobileTokenCreate,
  type MobileTokenDelete,
  type MobileTokenRead,
  type ScheduleCreate,
  type SchedulePatch,
  type ScheduleRead,
  type VoiceRead,
  type VoiceUploadSlot,
  type WebPushCreate,
  type WebPushDelete,
} from "../schemas/care.ts";
import {
  HubClaimResponseSchema,
  type BandPairRequest,
  type BandPatch,
  type HubClaimRequest,
  type HubSettingsPatch,
  type SpeakNowRequest,
} from "../schemas/device.ts";
import {
  ElderReadSchema,
  HouseholdReadSchema,
  InviteResponseSchema,
  OverviewResponseSchema,
  type ElderCreate,
  type ElderPatch,
  type ElderRead,
  type HouseholdCreate,
  type HouseholdPatch,
  type HouseholdRead,
  type InviteResponse,
  type JoinInviteRequest,
  type OverviewResponse,
} from "../schemas/household.ts";
import { IncidentReadSchema, type IncidentRead, type IncidentResolveRequest } from "../schemas/incident.ts";
import { createAdminOrgEndpoints } from "./admin-org-endpoints.ts";
import { createHttpRequester, type FamilyApiClientConfig } from "./http.ts";

const StatusOkSchema = z.object({ status: z.string() }).passthrough();
const AuthResultSchema = z.union([BffSessionResultSchema, TokensResponseSchema]);
const HubSettingsReadSchema = z.object({
  id: z.number(),
  speaker_volume: z.number(),
  led_brightness: z.number(),
  grace_period_sec: z.number(),
});
const BandPairReadSchema = z.object({
  id: z.number(),
  slot_index: z.number(),
  ble_mac: z.string(),
  wear_mode: z.string(),
  elder_profile_id: z.number().nullable().optional(),
});
const BandPatchReadSchema = z.object({
  id: z.number(),
  slot_index: z.number(),
  wear_mode: z.string(),
  elder_profile_id: z.number().nullable(),
});

export function createFamilyApiClient(config: FamilyApiClientConfig) {
  const http = createHttpRequester(config);

  const persistBearerTokensIfPresent = async (res: AuthResult): Promise<AuthResult> => {
    if (config.authMode === "bearer" && "access_token" in res) {
      await config.tokenStorage?.setTokens({
        accessToken: res.access_token,
        refreshToken: res.refresh_token ?? null,
      });
    }
    return res;
  };

  return {
    setUnauthorizedHandler: (fn: (() => void) | null) => http.setUnauthorizedHandler(fn),
    fetchVoiceBlob: (voiceId: number) => http.requestBlob(`/voice-messages/${voiceId}/stream`),
    voiceStreamUrl: (voiceId: number): string => `${http.baseUrl}/voice-messages/${voiceId}/stream`,

    login: async (payload: LoginRequest): Promise<AuthResult> =>
      persistBearerTokensIfPresent(
        await http.requestJson("/auth/login", AuthResultSchema, {
          method: "POST",
          body: payload,
          skipAuthRefresh: true,
          skipAuthHeader: true,
        })
      ),
    register: async (payload: RegisterRequest): Promise<AuthResult> =>
      persistBearerTokensIfPresent(
        await http.requestJson("/auth/register", AuthResultSchema, {
          method: "POST",
          body: payload,
          skipAuthRefresh: true,
          skipAuthHeader: true,
        })
      ),
    logout: async () => {
      try {
        const refreshToken =
          config.authMode === "bearer"
            ? (await config.tokenStorage?.getRefreshToken()) ?? null
            : null;
        return await http.requestJson("/auth/logout", StatusOkSchema, {
          method: "POST",
          body: refreshToken ? { refresh_token: refreshToken } : {},
          skipAuthRefresh: true,
        });
      } finally {
        if (config.authMode === "bearer") {
          await config.tokenStorage?.clearTokens();
        }
      }
    },
    getMe: (): Promise<AuthMe> => http.requestJson("/auth/me", AuthMeSchema),
    updateProfile: (payload: ProfileUpdate): Promise<AuthMe> =>
      http.requestJson("/auth/me", AuthMeSchema, { method: "PATCH", body: payload }),
    changePassword: (payload: PasswordChangeRequest): Promise<PasswordChangeResponse> =>
      http.requestJson("/auth/change-password", PasswordChangeResponseSchema, {
        method: "POST",
        body: payload,
      }),
    getWsTicket: (): Promise<WsTicketResponse> =>
      http.requestJson("/auth/ws-ticket", WsTicketResponseSchema, { method: "POST", body: {} }),
    listSessions: (): Promise<SessionItem[]> =>
      http.requestJson("/auth/sessions", z.array(SessionItemSchema)),
    revokeSession: (sessionId: number) =>
      http.requestJson(`/auth/sessions/${sessionId}`, StatusOkSchema, { method: "DELETE" }),

    listHouseholds: (): Promise<HouseholdRead[]> =>
      http.requestJson("/households", z.array(HouseholdReadSchema)),
    createHousehold: (payload: HouseholdCreate): Promise<HouseholdRead> =>
      http.requestJson("/households", HouseholdReadSchema, { method: "POST", body: payload }),
    patchHousehold: (householdId: number, payload: HouseholdPatch): Promise<HouseholdRead> =>
      http.requestJson(`/households/${householdId}`, HouseholdReadSchema, {
        method: "PATCH",
        body: payload,
      }),
    getOverview: (householdId: number): Promise<OverviewResponse> =>
      http.requestJson(`/households/${householdId}/overview`, OverviewResponseSchema),
    createInvite: (householdId: number): Promise<InviteResponse> =>
      http.requestJson(`/households/${householdId}/invite`, InviteResponseSchema, {
        method: "POST",
        body: {},
      }),
    joinHousehold: (payload: JoinInviteRequest): Promise<HouseholdRead> =>
      http.requestJson("/households/join", HouseholdReadSchema, { method: "POST", body: payload }),
    transferHouseholdOwner: (householdId: number, userId: number) =>
      http.requestJson(`/households/${householdId}/transfer-owner`, StatusOkSchema, {
        method: "POST",
        body: { user_id: userId },
      }),
    removeHouseholdMember: (householdId: number, userId: number) =>
      http.requestJson(`/households/${householdId}/members/${userId}`, StatusOkSchema, {
        method: "DELETE",
      }),

    listElders: (householdId: number): Promise<ElderRead[]> =>
      http.requestJson(`/households/${householdId}/elders`, z.array(ElderReadSchema)),
    createElder: (householdId: number, payload: ElderCreate): Promise<ElderRead> =>
      http.requestJson(`/households/${householdId}/elders`, ElderReadSchema, {
        method: "POST",
        body: payload,
      }),
    patchElder: (elderId: number, payload: ElderPatch): Promise<ElderRead> =>
      http.requestJson(`/elders/${elderId}`, ElderReadSchema, { method: "PATCH", body: payload }),
    deleteElder: (elderId: number) =>
      http.requestJson(`/elders/${elderId}`, StatusOkSchema, { method: "DELETE" }),

    claimHub: (payload: HubClaimRequest) =>
      http.requestJson("/hubs/claim", HubClaimResponseSchema, { method: "POST", body: payload }),
    unclaimHub: (hubId: number) =>
      http.requestJson(`/hubs/${hubId}/unclaim`, StatusOkSchema, { method: "POST", body: {} }),
    patchHubSettings: (hubId: number, payload: HubSettingsPatch) =>
      http.requestJson(`/hubs/${hubId}/settings`, HubSettingsReadSchema, {
        method: "PATCH",
        body: payload,
      }),
    speakNow: (hubId: number, payload: SpeakNowRequest) =>
      http.requestJson(`/hubs/${hubId}/speak-now`, StatusOkSchema, { method: "POST", body: payload }),
    selfTestHub: (hubId: number) =>
      http.requestJson(`/hubs/${hubId}/self-test`, StatusOkSchema, { method: "POST", body: {} }),

    pairBand: (hubId: number, payload: BandPairRequest) =>
      http.requestJson(`/hubs/${hubId}/bands`, BandPairReadSchema, { method: "POST", body: payload }),
    patchBand: (bandId: number, payload: BandPatch) =>
      http.requestJson(`/bands/${bandId}`, BandPatchReadSchema, { method: "PATCH", body: payload }),
    deleteBand: (bandId: number) =>
      http.requestJson(`/bands/${bandId}`, StatusOkSchema, { method: "DELETE" }),

    listVoices: (householdId: number): Promise<VoiceRead[]> =>
      http.requestJson(`/households/${householdId}/voice-messages`, z.array(VoiceReadSchema)),
    uploadVoice: (
      householdId: number,
      slotKey: VoiceUploadSlot,
      title: string,
      audioFile: VoiceUploadFile,
      audioCodec: "pcm_16k" | "pcm_24k"
    ): Promise<VoiceRead> => {
      const fd = new FormData();
      fd.append("slot_key", slotKey);
      fd.append("title", title);
      fd.append("audio_codec", audioCodec);
      if (typeof Blob !== "undefined" && audioFile instanceof Blob) {
        fd.append("audio", audioFile, `${slotKey}.wav`);
      } else {
        fd.append("audio", audioFile as unknown as Blob);
      }
      return http.requestJson(`/households/${householdId}/voice-messages`, VoiceReadSchema, {
        method: "POST",
        formData: fd,
      });
    },
    deleteVoice: (voiceId: number) =>
      http.requestJson(`/voice-messages/${voiceId}`, StatusOkSchema, { method: "DELETE" }),

    listSchedules: (householdId: number): Promise<ScheduleRead[]> =>
      http.requestJson(`/households/${householdId}/schedules`, z.array(ScheduleReadSchema)),
    createSchedule: (householdId: number, payload: ScheduleCreate): Promise<ScheduleRead> =>
      http.requestJson(`/households/${householdId}/schedules`, ScheduleReadSchema, {
        method: "POST",
        body: payload,
      }),
    patchSchedule: (scheduleId: number, payload: SchedulePatch): Promise<ScheduleRead> =>
      http.requestJson(`/schedules/${scheduleId}`, ScheduleReadSchema, {
        method: "PATCH",
        body: payload,
      }),
    deleteSchedule: (scheduleId: number) =>
      http.requestJson(`/schedules/${scheduleId}`, StatusOkSchema, { method: "DELETE" }),

    listIncidents: (householdId: number): Promise<IncidentRead[]> =>
      http.requestJson(`/households/${householdId}/incidents`, z.array(IncidentReadSchema)),
    claimCheckIncident: (incidentId: number): Promise<IncidentRead> =>
      http.requestJson(`/incidents/${incidentId}/claim-check`, IncidentReadSchema, {
        method: "POST",
        body: {},
      }),
    resolveIncident: (incidentId: number, payload: IncidentResolveRequest): Promise<IncidentRead> =>
      http.requestJson(`/incidents/${incidentId}/resolve`, IncidentReadSchema, {
        method: "POST",
        body: payload,
      }),

    registerWebPushSubscription: (payload: WebPushCreate) =>
      http.requestJson("/push/web-subscription", StatusOkSchema, { method: "POST", body: payload }),
    unregisterWebPushSubscription: (payload: WebPushDelete) =>
      http.requestJson("/push/web-subscription", StatusOkSchema, { method: "DELETE", body: payload }),
    registerMobilePushToken: (payload: MobileTokenCreate): Promise<MobileTokenRead> =>
      http.requestJson("/push/register-mobile", MobileTokenReadSchema, {
        method: "POST",
        body: payload,
      }),
    unregisterMobilePushToken: (payload: MobileTokenDelete) =>
      http.requestJson("/push/register-mobile", StatusOkSchema, { method: "DELETE", body: payload }),

    ...createAdminOrgEndpoints(http),
  };
}

export type FamilyApiClient = ReturnType<typeof createFamilyApiClient>;
