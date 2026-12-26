import { hasValidPhoneDigits, PHONE_PATTERN } from "../utils/phone.ts";
import { z } from "zod";
import { QuickVoiceSummarySchema } from "./care.ts";
import { BandOverviewSchema, HubOverviewSchema } from "./device.ts";
import { ActiveIncidentOverviewSchema } from "./incident.ts";

export const RoleSchema = z.enum(["owner", "member"]);

export const HeroStateSchema = z.enum([
  "SAFE_CHECKED_IN",
  "PENDING_CHECKIN",
  "HUB_OFFLINE",
  "CRITICAL_ALERT",
  "CHECKING_BY_MEMBER",
]);

const HH_MM_REGEX = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

export const HouseholdCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Vui lòng đặt tên cho hộ gia đình.")
    .max(120, "Tên hộ gia đình tối đa 120 ký tự."),
  timezone: z.string().trim().max(50).default("Asia/Ho_Chi_Minh"),
});

export const HouseholdReadSchema = HouseholdCreateSchema.extend({
  id: z.number().int().positive().optional(),
  address: z.string().nullable().optional(),
  quiet_hours_enabled: z.boolean().optional(),
  quiet_start_time: z.string().optional(),
  quiet_end_time: z.string().optional(),
  silence_threshold_hours: z.number().int().min(4).max(24).optional(),
  neighbor_name: z.string().nullable().optional(),
  neighbor_phone: z.string().nullable().optional(),
  ios_critical_alerts_enabled: z.boolean().optional(),
});

export const HouseholdPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  address: z.string().max(255).nullable().optional(),
  neighbor_name: z.string().max(150).nullable().optional(),
  neighbor_phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN)
    .refine(hasValidPhoneDigits, "Số điện thoại phải gồm 6-15 chữ số.")
    .nullable()
    .optional(),
  timezone: z.string().max(50).optional(),
  silence_threshold_hours: z.number().int().min(4).max(24).optional(),
  quiet_hours_enabled: z.boolean().optional(),
  quiet_start_time: z.string().regex(HH_MM_REGEX).optional(),
  quiet_end_time: z.string().regex(HH_MM_REGEX).optional(),
});

export const InviteResponseSchema = z.object({
  invite_code: z.string().regex(/^[0-9]{6}$/),
  expires_at: z.string().optional(),
});

export const JoinInviteRequestSchema = z.object({
  invite_code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "Mã mời gia đình gồm đúng 6 chữ số."),
  relationship_label: z.string().max(60).nullable().optional(),
});

export const TransferOwnerRequestSchema = z.object({
  user_id: z.number().int().positive(),
});

export const ElderCreateSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên gọi của ba hoặc mẹ.")
    .max(80),
  phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN)
    .refine(hasValidPhoneDigits, "Số điện thoại phải gồm 6-15 chữ số.")
    .nullable()
    .optional(),
  birth_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày sinh không hợp lệ.")
    .nullable()
    .optional(),
  gender: z.enum(["male", "female", "other"]).nullable().optional(),
  mobility_group: z
    .enum(["independent", "rehab", "assisted"])
    .default("independent"),
});

export const ElderReadSchema = ElderCreateSchema.extend({
  id: z.number().int().positive(),
});

export const ElderPatchSchema = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN)
    .refine(hasValidPhoneDigits, "Số điện thoại phải gồm 6-15 chữ số.")
    .nullable()
    .optional(),
  birth_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày sinh không hợp lệ.")
    .nullable()
    .optional(),
  gender: z.enum(["male", "female", "other"]).nullable().optional(),
  mobility_group: z.enum(["independent", "rehab", "assisted"]).optional(),
});

export const WeekDotSchema = z.object({
  date: z.string(),
  checked_in: z.boolean(),
});

export const TodayCheckinSchema = z.object({
  date: z.string(),
  first_checkin_at: z.string(),
  source: z.enum(["hub_button", "voice_reply"]),
  week_dots: z.array(WeekDotSchema),
});

export const OverviewResponseSchema = z.object({
  household: z.object({
    id: z.number().int().positive().optional(),
    name: z.string(),
    timezone: z.string(),
  }),
  hero_state: HeroStateSchema,
  active_incident: ActiveIncidentOverviewSchema.nullable(),
  today_checkin: TodayCheckinSchema.nullable(),
  hub: HubOverviewSchema.nullable(),
  bands: z.array(BandOverviewSchema),
  quick_voices: z.array(QuickVoiceSummarySchema),
});

export type Role = z.infer<typeof RoleSchema>;
export type HeroState = z.infer<typeof HeroStateSchema>;
export type HouseholdCreate = z.infer<typeof HouseholdCreateSchema>;
export type HouseholdRead = z.infer<typeof HouseholdReadSchema>;
export type HouseholdPatch = z.infer<typeof HouseholdPatchSchema>;
export type InviteResponse = z.infer<typeof InviteResponseSchema>;
export type JoinInviteRequest = z.infer<typeof JoinInviteRequestSchema>;
export type ElderCreate = z.infer<typeof ElderCreateSchema>;
export type ElderRead = z.infer<typeof ElderReadSchema>;
export type ElderPatch = z.infer<typeof ElderPatchSchema>;
export type WeekDot = z.infer<typeof WeekDotSchema>;
export type TodayCheckin = z.infer<typeof TodayCheckinSchema>;
export type OverviewResponse = z.infer<typeof OverviewResponseSchema>;
