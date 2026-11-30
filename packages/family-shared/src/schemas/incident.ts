import { z } from "zod";

export const ResolutionSchema = z.enum(["resolved", "false_alarm"]);
export const IncidentStatusSchema = z.enum([
  "open",
  "checking",
  "resolved",
  "false_alarm",
]);
export const IncidentTypeSchema = z.enum([
  "critical_fall",
  "soft_fall",
  "abnormal_silence",
  "sos_button",
  "hub_offline",
  "hub_power_lost",
  "band_battery_low",
]);
export const SeveritySchema = z.enum(["info", "warning", "critical"]);

export const IncidentResolveRequestSchema = z.object({
  status: ResolutionSchema,
  resolution_note: z.string().max(3000).nullable().optional(),
});

export const IncidentReadSchema = z.object({
  id: z.number().int().positive(),
  incident_type: IncidentTypeSchema,
  severity: SeveritySchema,
  status: IncidentStatusSchema,
  occurred_at: z.string(),
  checking_by_user_id: z.number().int().positive().nullable(),
  resolved_at: z.string().nullable(),
  resolution_note: z.string().nullable().optional(),
});

export const ActiveIncidentOverviewSchema = z.object({
  id: z.number().int().positive(),
  incident_type: IncidentTypeSchema,
  severity: SeveritySchema,
  status: z.enum(["open", "checking"]),
  occurred_at: z.string(),
  checking_by_user_id: z.number().int().positive().nullable(),
  checking_by_name: z.string().nullable(),
});

export const CheckinEventSchema = z.object({
  type: z.literal("checkin_event"),
  event_uuid: z.string().min(1).max(64),
  occurred_at: z.number().int().nonnegative(),
  uptime_offset_ms: z.number().int().nonnegative().default(0),
  source: z.enum(["hub_button", "voice_reply"]),
});

export const SafetyEventSchema = z.object({
  type: z.literal("safety_event"),
  event_uuid: z.string().min(1).max(64),
  occurred_at: z.number().int().nonnegative(),
  uptime_offset_ms: z.number().int().nonnegative().default(0),
  event: z.enum(["critical_fall", "soft_fall", "sos_button"]),
  band_slot: z.union([z.literal(1), z.literal(2)]).nullable().optional(),
  ai_class: z.number().int().min(0).max(4).nullable().optional(),
  ai_confidence_pct: z.number().int().min(0).max(100).nullable().optional(),
});

export type Resolution = z.infer<typeof ResolutionSchema>;
export type IncidentStatus = z.infer<typeof IncidentStatusSchema>;
export type IncidentType = z.infer<typeof IncidentTypeSchema>;
export type IncidentResolveRequest = z.infer<typeof IncidentResolveRequestSchema>;
export type IncidentRead = z.infer<typeof IncidentReadSchema>;
export type ActiveIncidentOverview = z.infer<typeof ActiveIncidentOverviewSchema>;
