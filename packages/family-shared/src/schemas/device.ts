import { z } from "zod";

export const OFFLINE_THRESHOLD_SECONDS = 300 as const;

export const ConnectionTypeSchema = z.enum(["wifi", "lte_4g"]);
export const WearModeSchema = z.enum(["wrist_band", "chest_pendant"]);
export const BandSafetyStatusSchema = z.enum([
  "normal",
  "battery_low",
  "disconnected",
]);

export const ServerTimeResponseSchema = z.object({
  unix_ts: z.number().int().nonnegative(),
});

export const HubClaimRequestSchema = z.object({
  household_id: z.number().int().positive(),
  serial_code: z.string().trim().min(1).max(32),
  claim_pin: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{8}$/, "Mã PIN gồm 8 ký tự chữ hoa và số."),
});

export const HubClaimResponseSchema = z.object({
  id: z.number().int().positive(),
  serial_code: z.string(),
  household_id: z.number().int().positive(),
});

export const HubSettingsPatchSchema = z.object({
  speaker_volume: z.number().int().min(0).max(100).optional(),
  led_brightness: z.number().int().min(0).max(100).optional(),
  grace_period_sec: z.number().int().min(10).max(30).optional(),
});

export const HubOverviewSchema = z.object({
  id: z.number().int().positive(),
  serial_code: z.string(),
  is_online: z.boolean(),
  capabilities: z.array(z.string()).optional(),
  connection_type: ConnectionTypeSchema,
  is_charging_ac: z.boolean(),
  battery_pct: z.number().int().min(0).max(100).nullable(),
  mic_muted_hw: z.boolean(),
  last_heartbeat_at: z.string().nullable(),
  speaker_volume: z.number().int().min(0).max(100).optional(),
  led_brightness: z.number().int().min(0).max(100).optional(),
  grace_period_sec: z.number().int().min(10).max(30).optional(),
  rssi_dbm: z.number().int().nullable().optional(),
  firmware_version: z.string().nullable().optional(),
});

export const SpeakNowRequestSchema = z
  .object({
    mode: z.enum(["tts", "voice_slot"]),
    text: z.string().min(1).max(300).nullable().optional(),
    voice_message_id: z.number().int().positive().nullable().optional(),
    override_quiet_hours: z.boolean().default(false),
  })
  .superRefine((val, ctx) => {
    if (val.mode === "tts" && (!val.text || val.voice_message_id != null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Chế độ đọc văn bản cần nội dung lời nhắn.",
      });
    }
    if (val.mode === "voice_slot" && (val.voice_message_id == null || val.text != null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Chế độ phát bản thu cần chọn một lời nhắn đã ghi.",
      });
    }
  });

export const BandPairRequestSchema = z.object({
  slot_index: z.union([z.literal(1), z.literal(2)]),
  ble_mac: z
    .string()
    .trim()
    .regex(/^(?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/, "Địa chỉ MAC phải có dạng AA:BB:CC:DD:EE:01."),
  wear_mode: WearModeSchema.default("wrist_band"),
  elder_profile_id: z.number().int().positive().nullable().optional(),
});

export const BandPatchSchema = z.object({
  elder_profile_id: z.number().int().positive().nullable().optional(),
  wear_mode: WearModeSchema.optional(),
});

export const BandOverviewSchema = z.object({
  id: z.number().int().positive(),
  slot_index: z.union([z.literal(1), z.literal(2)]),
  elder_profile_id: z.number().int().positive().nullable().optional(),
  elder_name: z.string(),
  elder_phone: z.string().nullable(),
  ble_mac: z.string().optional(),
  wear_mode: WearModeSchema,
  is_ble_connected: z.boolean(),
  battery_pct: z.number().int().min(0).max(100).nullable(),
  steps_today: z.number().int().nonnegative(),
  activity_minutes_today: z.number().int().nonnegative(),
  safety_status: BandSafetyStatusSchema,
});

export const HubTelemetryBandSchema = z.object({
  slot: z.union([z.literal(1), z.literal(2)]),
  mac: z.string().optional(),
  connected: z.boolean(),
  battery_pct: z.number().int().min(0).max(100),
  steps: z.number().int().nonnegative(),
  activity_min: z.number().int().nonnegative(),
});

export const HubTelemetryRequestSchema = z.object({
  rssi_dbm: z.number().int(),
  battery_pct: z.number().int().min(0).max(100),
  is_charging_ac: z.boolean(),
  mic_muted_hw: z.boolean(),
  bands: z.array(HubTelemetryBandSchema).default([]),
});

export function parseHubQrPayload(raw: string): { serial_code: string; claim_pin: string } | null {
  if (raw.length > 256 || /\s/.test(raw)) return null;
  const match = /^LUMO2:([A-Za-z0-9_-]{1,32}):([A-Za-z0-9]{8})$/.exec(raw);
  const [, serial, pin] = match ?? [];
  return serial && pin ? { serial_code: serial, claim_pin: pin.toUpperCase() } : null;
}

export function formatInviteQrPayload(inviteCode: string): string {
  return `LUMOINVITE:${inviteCode.trim()}`;
}

export function parseInviteQrPayload(raw: string): string | null {
  if (raw.length > 256) return null;
  const match = /^LUMOINVITE:([0-9]{6})$/.exec(raw.trim());
  return match?.[1] ?? null;
}

export function parseBandQrPayload(raw: string): string | null {
  if (raw.length > 256) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^LUMOBAND:((?:[0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2})$/i);
  if (match && match[1]) {
    return match[1].toUpperCase();
  }
  return null;
}

export function isHubHeartbeatStale(
  lastHeartbeatAt: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastHeartbeatAt) return true;
  const parsed = Date.parse(lastHeartbeatAt);
  if (Number.isNaN(parsed)) return true;
  return nowMs - parsed > OFFLINE_THRESHOLD_SECONDS * 1000;
}

export type ConnectionType = z.infer<typeof ConnectionTypeSchema>;
export type WearMode = z.infer<typeof WearModeSchema>;
export type BandSafetyStatus = z.infer<typeof BandSafetyStatusSchema>;
export type HubClaimRequest = z.infer<typeof HubClaimRequestSchema>;
export type HubSettingsPatch = z.infer<typeof HubSettingsPatchSchema>;
export type HubOverview = z.infer<typeof HubOverviewSchema>;
export type SpeakNowRequest = z.infer<typeof SpeakNowRequestSchema>;
export type BandPairRequest = z.infer<typeof BandPairRequestSchema>;
export type BandPatch = z.infer<typeof BandPatchSchema>;
export type BandOverview = z.infer<typeof BandOverviewSchema>;
export type HubTelemetryRequest = z.infer<typeof HubTelemetryRequestSchema>;
