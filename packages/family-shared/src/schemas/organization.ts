import { hasValidPhoneDigits, PHONE_PATTERN } from "../utils/phone.ts";
import { z } from "zod";
import { IncidentStatusSchema, SeveritySchema } from "./incident.ts";

export const OrgTypeSchema = z.enum([
  "nursing_home",
  "disability_center",
  "clinic",
  "insurance_partner",
]);

export const OrgRoleSchema = z.enum(["org_admin", "care_staff", "viewer"]);

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;

export const OrganizationCreateSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên tổ chức.").max(150),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(SLUG_REGEX, "Slug chỉ gồm chữ thường, số và dấu gạch ngang (3-64 ký tự)."),
  org_type: OrgTypeSchema.default("nursing_home"),
  contact_phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN)
    .refine(hasValidPhoneDigits, "Số điện thoại phải gồm 6-15 chữ số.")
    .nullable()
    .optional(),
  address: z.string().trim().max(255).nullable().optional(),
  timezone: z.string().trim().max(50).default("Asia/Ho_Chi_Minh"),
  ios_critical_alerts_enabled: z.boolean().default(false),
});

export const OrganizationPatchSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  org_type: OrgTypeSchema.optional(),
  contact_phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN)
    .refine(hasValidPhoneDigits, "Số điện thoại phải gồm 6-15 chữ số.")
    .nullable()
    .optional(),
  address: z.string().trim().max(255).nullable().optional(),
  timezone: z.string().trim().max(50).optional(),
  ios_critical_alerts_enabled: z.boolean().optional(),
  is_active: z.boolean().optional(),
});

export const OrganizationReadSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  slug: z.string(),
  org_type: OrgTypeSchema,
  contact_phone: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  timezone: z.string(),
  ios_critical_alerts_enabled: z.boolean().default(false),
  is_active: z.boolean().default(true),
  my_role: OrgRoleSchema.nullable().optional(),
});

export const OrgMemberAddSchema = z
  .object({
    user_id: z.number().int().positive().nullable().optional(),
    email: z.string().trim().min(3).max(255).nullable().optional(),
    role: OrgRoleSchema.default("care_staff"),
  })
  .refine(
    (v) => v.user_id != null || Boolean(v.email && v.email.trim().length > 0),
    { message: "Phải cung cấp user_id hoặc email nhân sự." }
  );

export const OrgMemberReadSchema = z.object({
  user_id: z.number().int().positive(),
  email: z.string(),
  full_name: z.string(),
  role: OrgRoleSchema,
  joined_at: z.string(),
});

export const OrgHouseholdCreateSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên phòng / hộ.").max(120),
  timezone: z.string().trim().max(50).default("Asia/Ho_Chi_Minh"),
  ios_critical_alerts_enabled: z.boolean().default(false),
});

export const OrgHouseholdAttachSchema = z.object({
  household_id: z.number().int().positive(),
});

export const OrgRoomSummarySchema = z.object({
  household_id: z.number().int().positive(),
  name: z.string(),
  timezone: z.string(),
  ios_critical_alerts_enabled: z.boolean(),
  hero_state: z.string(),
  hub_serial_code: z.string().nullable().optional(),
  hub_is_online: z.boolean().default(false),
  open_incidents_count: z.number().int().nonnegative().default(0),
  last_checkin_at: z.string().nullable().optional(),
});

export const OrgDashboardReadSchema = z.object({
  organization: OrganizationReadSchema,
  total_rooms: z.number().int().nonnegative(),
  online_hubs: z.number().int().nonnegative(),
  open_incidents: z.number().int().nonnegative(),
  checking_incidents: z.number().int().nonnegative(),
  checked_in_today_rooms: z.number().int().nonnegative(),
  rooms: z.array(OrgRoomSummarySchema),
});

export const OrgIncidentReadSchema = z.object({
  id: z.number().int().positive(),
  household_id: z.number().int().positive(),
  household_name: z.string(),
  incident_type: z.string(),
  severity: SeveritySchema,
  status: IncidentStatusSchema,
  occurred_at: z.string(),
  checking_by_user_id: z.number().int().positive().nullable().optional(),
  checking_by_name: z.string().nullable().optional(),
  resolved_at: z.string().nullable().optional(),
});

export type OrgType = z.infer<typeof OrgTypeSchema>;
export type OrgRole = z.infer<typeof OrgRoleSchema>;
export type OrganizationCreate = z.infer<typeof OrganizationCreateSchema>;
export type OrganizationPatch = z.infer<typeof OrganizationPatchSchema>;
export type OrganizationRead = z.infer<typeof OrganizationReadSchema>;
export type OrgMemberAdd = z.infer<typeof OrgMemberAddSchema>;
export type OrgMemberRead = z.infer<typeof OrgMemberReadSchema>;
export type OrgHouseholdCreate = z.infer<typeof OrgHouseholdCreateSchema>;
export type OrgHouseholdAttach = z.infer<typeof OrgHouseholdAttachSchema>;
export type OrgRoomSummary = z.infer<typeof OrgRoomSummarySchema>;
export type OrgDashboardRead = z.infer<typeof OrgDashboardReadSchema>;
export type OrgIncidentRead = z.infer<typeof OrgIncidentReadSchema>;

export const OrgInviteRequestSchema = z.object({
  email: z.string().trim().email(),
  role: OrgRoleSchema.default("care_staff"),
});

export const OrgInviteResponseSchema = z.object({
  id: z.number().int().positive(),
  organization_id: z.number().int().positive(),
  invited_email: z.string().email(),
  role: OrgRoleSchema,
  invite_code: z.string().min(1),
  expires_at: z.string(),
});

export const OrgJoinRequestSchema = z.object({ invite_code: z.string().trim().min(1).max(256) });
