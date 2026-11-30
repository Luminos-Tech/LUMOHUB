import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import {
  AuthMeSchema,
  BandPairRequestSchema,
  BandPatchSchema,
  DeviceVoiceItemSchema,
  ElderCreateSchema,
  ElderPatchSchema,
  ElderReadSchema,
  ErrorEnvelopeSchema,
  HouseholdCreateSchema,
  HouseholdPatchSchema,
  HouseholdReadSchema,
  HubClaimRequestSchema,
  HubSettingsPatchSchema,
  HubTelemetryRequestSchema,
  IncidentReadSchema,
  IncidentResolveRequestSchema,
  InviteResponseSchema,
  JoinInviteRequestSchema,
  LoginRequestSchema,
  MobileTokenCreateSchema,
  MobileTokenDeleteSchema,
  MobileTokenReadSchema,
  OverviewResponseSchema,
  PasswordChangeRequestSchema,
  PasswordChangeResponseSchema,
  ProfileUpdateSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
  ScheduleCreateSchema,
  SchedulePatchSchema,
  ScheduleReadSchema,
  ServerTimeResponseSchema,
  SessionItemSchema,
  SpeakNowRequestSchema,
  TransferOwnerRequestSchema,
  VoiceReadSchema,
  VoiceUploadSchema,
  WebPushCreateSchema,
  WebPushDeleteSchema,
  WsAuthFrameSchema,
  WsFamilyServerMessageSchema,
  WsTicketResponseSchema,
} from "../src/index.ts";
import { verifyPhase4Contracts } from "./verify-phase4-contracts.ts";

const contractsPath = resolve(
  process.cwd(),
  "../../backend/tests/fixtures/v2_contracts.json"
);
const contracts = JSON.parse(readFileSync(contractsPath, "utf8")) as {
  spec_version: string;
  rest: Record<string, Record<string, unknown>>;
  websocket: Record<string, unknown[]>;
};

let checked = 0;

function verify(label: string, schema: z.ZodTypeAny, data: unknown): void {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error(`CONTRACT MISMATCH [${label}]:`, result.error.issues);
    process.exit(1);
  }
  checked += 1;
}

const rest = contracts.rest;
verify("GET /api/v2/time", ServerTimeResponseSchema, rest["GET /api/v2/time"]?.response);
verify(
  "GET /api/v2/households/{id}/overview",
  OverviewResponseSchema,
  rest["GET /api/v2/households/{id}/overview"]?.response
);
verify("POST /api/v2/hubs/claim", HubClaimRequestSchema, rest["POST /api/v2/hubs/claim"]?.request);
verify(
  "POST /api/v2/hubs/{id}/speak-now",
  SpeakNowRequestSchema,
  rest["POST /api/v2/hubs/{id}/speak-now"]?.request
);
verify("POST /api/v2/auth/login", LoginRequestSchema, rest["POST /api/v2/auth/login"]?.request);
verify(
  "POST /api/v2/auth/register",
  RegisterRequestSchema,
  rest["POST /api/v2/auth/register"]?.request
);
verify(
  "POST /api/v2/auth/refresh",
  RefreshRequestSchema,
  rest["POST /api/v2/auth/refresh"]?.request
);
verify(
  "POST /api/v2/auth/ws-ticket",
  WsTicketResponseSchema,
  rest["POST /api/v2/auth/ws-ticket"]?.response
);
verify("POST /api/v2/households", HouseholdCreateSchema, rest["POST /api/v2/households"]?.request);
verify(
  "GET /api/v2/households",
  z.array(HouseholdReadSchema),
  rest["GET /api/v2/households"]?.response
);
verify(
  "POST /api/v2/households/{id}/elders",
  ElderCreateSchema,
  rest["POST /api/v2/households/{id}/elders"]?.request
);
verify(
  "POST /api/v2/hubs/{id}/bands",
  BandPairRequestSchema,
  rest["POST /api/v2/hubs/{id}/bands"]?.request
);
verify(
  "PATCH /api/v2/hubs/{id}/settings",
  HubSettingsPatchSchema,
  rest["PATCH /api/v2/hubs/{id}/settings"]?.request
);
verify(
  "POST /api/v2/incidents/{iid}/resolve",
  IncidentResolveRequestSchema,
  rest["POST /api/v2/incidents/{iid}/resolve"]?.request
);
verify(
  "POST /api/v2/incidents/{iid}/claim-check",
  ErrorEnvelopeSchema,
  rest["POST /api/v2/incidents/{iid}/claim-check"]?.error
);
verify(
  "POST /api/v2/households/{id}/schedules",
  ScheduleCreateSchema,
  rest["POST /api/v2/households/{id}/schedules"]?.request
);
const multipart = rest["POST /api/v2/households/{id}/voice-messages"]?.multipart as Record<
  string,
  unknown
>;
verify("POST /api/v2/households/{id}/voice-messages", VoiceUploadSchema, {
  slot_key: multipart.slot_key,
  title: multipart.title,
});
verify("GET /api/v2/auth/me", AuthMeSchema, rest["GET /api/v2/auth/me"]?.response);
verify("PATCH /api/v2/auth/me (request)", ProfileUpdateSchema, rest["PATCH /api/v2/auth/me"]?.request);
verify(
  "POST /api/v2/auth/change-password (request)",
  PasswordChangeRequestSchema,
  rest["POST /api/v2/auth/change-password"]?.request
);
verify("PATCH /api/v2/auth/me (response)", AuthMeSchema, rest["PATCH /api/v2/auth/me"]?.response);
verify(
  "POST /api/v2/auth/change-password (response)",
  PasswordChangeResponseSchema,
  rest["POST /api/v2/auth/change-password"]?.response
);
verify(
  "GET /api/v2/auth/sessions",
  z.array(SessionItemSchema),
  rest["GET /api/v2/auth/sessions"]?.response
);
verify(
  "PATCH /api/v2/households/{id}",
  HouseholdPatchSchema,
  rest["PATCH /api/v2/households/{id}"]?.request
);
verify(
  "POST /api/v2/households/{id}/invite",
  InviteResponseSchema,
  rest["POST /api/v2/households/{id}/invite"]?.response
);
verify(
  "POST /api/v2/households/join",
  JoinInviteRequestSchema,
  rest["POST /api/v2/households/join"]?.request
);
verify(
  "POST /api/v2/households/{id}/transfer-owner",
  TransferOwnerRequestSchema,
  rest["POST /api/v2/households/{id}/transfer-owner"]?.request
);
verify(
  "GET /api/v2/households/{id}/elders",
  z.array(ElderReadSchema),
  rest["GET /api/v2/households/{id}/elders"]?.response
);
verify("PATCH /api/v2/elders/{eid}", ElderPatchSchema, rest["PATCH /api/v2/elders/{eid}"]?.request);
verify("PATCH /api/v2/bands/{bid}", BandPatchSchema, rest["PATCH /api/v2/bands/{bid}"]?.request);
verify(
  "GET /api/v2/households/{id}/voice-messages",
  z.array(VoiceReadSchema),
  rest["GET /api/v2/households/{id}/voice-messages"]?.response
);
verify(
  "GET /api/v2/device/voice-messages",
  z.array(DeviceVoiceItemSchema),
  rest["GET /api/v2/device/voice-messages"]?.response
);
verify(
  "GET /api/v2/households/{id}/schedules",
  z.array(ScheduleReadSchema),
  rest["GET /api/v2/households/{id}/schedules"]?.response
);
verify(
  "PATCH /api/v2/schedules/{sid}",
  SchedulePatchSchema,
  rest["PATCH /api/v2/schedules/{sid}"]?.request
);
verify(
  "GET /api/v2/households/{id}/incidents",
  z.array(IncidentReadSchema),
  rest["GET /api/v2/households/{id}/incidents"]?.response
);
verify(
  "POST /api/v2/push/web-subscription",
  WebPushCreateSchema,
  rest["POST /api/v2/push/web-subscription"]?.request
);
verify(
  "DELETE /api/v2/push/web-subscription",
  WebPushDeleteSchema,
  rest["DELETE /api/v2/push/web-subscription"]?.request
);
verify(
  "POST /api/v2/push/register-mobile (request)",
  MobileTokenCreateSchema,
  rest["POST /api/v2/push/register-mobile"]?.request
);
verify(
  "POST /api/v2/push/register-mobile (response)",
  MobileTokenReadSchema,
  rest["POST /api/v2/push/register-mobile"]?.response
);
verify(
  "DELETE /api/v2/push/register-mobile",
  MobileTokenDeleteSchema,
  rest["DELETE /api/v2/push/register-mobile"]?.request
);
verify(
  "POST /api/v2/push/mobile-token",
  MobileTokenCreateSchema,
  rest["POST /api/v2/push/mobile-token"]?.request
);
verify(
  "DELETE /api/v2/push/mobile-token",
  MobileTokenDeleteSchema,
  rest["DELETE /api/v2/push/mobile-token"]?.request
);
verify(
  "POST /api/v2/lumo/telemetry",
  HubTelemetryRequestSchema,
  rest["POST /api/v2/lumo/telemetry"]?.request
);

const wsFrames = contracts.websocket["/ws/family"] ?? [];
for (const frame of wsFrames) {
  const f = frame as { type: string };
  if (f.type === "auth") {
    verify("WS /ws/family auth", WsAuthFrameSchema, frame);
  } else {
    verify(`WS /ws/family ${f.type}`, WsFamilyServerMessageSchema, frame);
  }
}

verifyPhase4Contracts(rest, contracts.websocket, verify);

console.log(`VERIFIED ${checked} v2 contracts against v2_contracts.json (spec ${contracts.spec_version}).`);
