import { z } from "zod";
import { WsAuthFrameSchema } from "../schemas/auth.ts";
import { BandOverviewSchema, HubOverviewSchema } from "../schemas/device.ts";
import { TodayCheckinSchema } from "../schemas/household.ts";
import { IncidentStatusSchema } from "../schemas/incident.ts";

export const WsPingFrameSchema = z.object({
  type: z.literal("ping"),
});

export const WsPongFrameSchema = z.object({
  type: z.literal("pong"),
});

export const WsReadyFrameSchema = z.object({
  type: z.literal("ready"),
});

export const WsTelemetryUpdatedSchema = z.object({
  type: z.literal("telemetry.updated"),
  household_id: z.number().int().positive(),
  hub: HubOverviewSchema,
  bands: z.array(BandOverviewSchema),
});

export const WsCheckinRecordedSchema = z.object({
  type: z.literal("checkin.recorded"),
  household_id: z.number().int().positive(),
  checkin: TodayCheckinSchema,
});

export const WsIncidentTriggeredSchema = z.object({
  type: z.literal("incident.triggered"),
  household_id: z.number().int().positive(),
  incident_id: z.number().int().positive(),
  status: IncidentStatusSchema,
});

export const WsIncidentCheckingSchema = z.object({
  type: z.literal("incident.checking"),
  household_id: z.number().int().positive(),
  incident_id: z.number().int().positive(),
  status: z.literal("checking"),
  by: z.string().min(1),
});

export const WsIncidentResolvedSchema = z.object({
  type: z.literal("incident.resolved"),
  household_id: z.number().int().positive(),
  incident_id: z.number().int().positive(),
  status: z.enum(["resolved", "false_alarm"]),
});

export const WsVoiceSyncedSchema = z.object({
  type: z.literal("voice.synced"),
  household_id: z.number().int().positive(),
  voice_message_id: z.number().int().positive(),
});

export const WsBandDiscoveredSchema = z.object({
  type: z.literal("band.discovered"),
  household_id: z.number().int().positive(),
  hub_id: z.number().int().positive(),
  ble_mac: z.string().min(1),
  suggested_slot: z.union([z.literal(1), z.literal(2)]).nullable().optional(),
  rssi_dbm: z.number().int().nullable().optional(),
  device_name: z.string().nullable().optional(),
  qr_payload: z.string().nullable().optional(),
});

export const WsFamilyClientMessageSchema = z.discriminatedUnion("type", [
  WsAuthFrameSchema,
  WsPingFrameSchema,
]);

export const WsFamilyServerMessageSchema = z.discriminatedUnion("type", [
  WsReadyFrameSchema,
  WsPingFrameSchema,
  WsPongFrameSchema,
  WsTelemetryUpdatedSchema,
  WsCheckinRecordedSchema,
  WsIncidentTriggeredSchema,
  WsIncidentCheckingSchema,
  WsIncidentResolvedSchema,
  WsVoiceSyncedSchema,
  WsBandDiscoveredSchema,
]);

export type WsFamilyClientMessage = z.infer<typeof WsFamilyClientMessageSchema>;
export type WsFamilyServerMessage = z.infer<typeof WsFamilyServerMessageSchema>;
export type WsTelemetryUpdatedEvent = z.infer<typeof WsTelemetryUpdatedSchema>;
export type WsCheckinRecordedEvent = z.infer<typeof WsCheckinRecordedSchema>;
export type WsIncidentTriggeredEvent = z.infer<typeof WsIncidentTriggeredSchema>;
export type WsIncidentCheckingEvent = z.infer<typeof WsIncidentCheckingSchema>;
export type WsIncidentResolvedEvent = z.infer<typeof WsIncidentResolvedSchema>;
export type WsVoiceSyncedEvent = z.infer<typeof WsVoiceSyncedSchema>;
export type WsBandDiscoveredEvent = z.infer<typeof WsBandDiscoveredSchema>;

export function parseWsFamilyServerMessage(
  raw: unknown
): WsFamilyServerMessage | null {
  const res = WsFamilyServerMessageSchema.safeParse(raw);
  return res.success ? res.data : null;
}
