import { z } from "zod";

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const SHA256_REGEX = /^[0-9a-fA-F]{64}$/;

export const AdminAuditLogReadSchema = z.object({
  id: z.number().int().positive(),
  event_code: z.string(),
  actor_user_id: z.number().int().positive().nullable(),
  household_id: z.number().int().positive().nullable(),
  hub_id: z.number().int().positive().nullable(),
  ip_masked: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});

export const AdminOverviewReadSchema = z.object({
  users_total: z.number().int().nonnegative(),
  active_users: z.number().int().nonnegative(),
  households_total: z.number().int().nonnegative(),
  hubs_total: z.number().int().nonnegative(),
  hubs_online: z.number().int().nonnegative(),
  hubs_offline: z.number().int().nonnegative(),
  bands_total: z.number().int().nonnegative(),
  open_incidents: z.number().int().nonnegative(),
  checking_incidents: z.number().int().nonnegative(),
  recent_audit_logs: z.array(AdminAuditLogReadSchema),
});

export const AdminUserReadSchema = z.object({
  id: z.number().int().positive(),
  email: z.string(),
  full_name: z.string(),
  role: z.string(),
  is_active: z.boolean(),
  active_sessions: z.number().int().nonnegative(),
  created_at: z.string(),
});

export const AdminUserPatchSchema = z
  .object({
    role: z.enum(["user", "admin"]).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((v) => v.role !== undefined || v.is_active !== undefined, {
    message: "Cần truyền ít nhất một trường cần cập nhật.",
  });

export const AdminBandMetaSchema = z.object({
  id: z.number().int().positive(),
  slot_index: z.union([z.literal(1), z.literal(2)]),
  ble_mac: z.string(),
  is_ble_connected: z.boolean(),
  battery_pct: z.number().int().min(0).max(100).nullable(),
});

export const AdminHubReadSchema = z.object({
  id: z.number().int().positive(),
  serial_code: z.string(),
  household_id: z.number().int().positive().nullable(),
  firmware_version: z.string().nullable(),
  connection_type: z.string(),
  rssi_dbm: z.number().int().nullable(),
  is_online: z.boolean(),
  last_heartbeat_at: z.string().nullable(),
  bands: z.array(AdminBandMetaSchema),
});

export const AdminHubUnclaimResponseSchema = z.object({
  status: z.literal("unclaimed"),
  hub_id: z.number().int().positive(),
  previous_household_id: z.number().int().positive(),
});

export const AdminOtaDispatchRequestSchema = z.object({
  url: z
    .string()
    .trim()
    .min(12, "URL firmware OTA phải bắt đầu bằng https://")
    .max(512)
    .refine((u) => {
      try {
        const parsed = new URL(u);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    }, "URL firmware OTA bắt buộc phải là HTTPS hợp lệ."),
  version: z
    .string()
    .trim()
    .min(5)
    .max(64)
    .regex(SEMVER_REGEX, "Phiên bản firmware phải theo chuẩn semver (VD: 2.2.0)."),
  sha256: z
    .string()
    .trim()
    .regex(SHA256_REGEX, "Mã SHA-256 firmware phải gồm đúng 64 ký tự hex."),
});

export const AdminOtaDispatchResponseSchema = z.object({
  status: z.literal("dispatched"),
  hub_id: z.number().int().positive(),
  version: z.string(),
  url: z.string(),
  sha256: z.string(),
});

export type AdminAuditLogRead = z.infer<typeof AdminAuditLogReadSchema>;
export type AdminOverviewRead = z.infer<typeof AdminOverviewReadSchema>;
export type AdminUserRead = z.infer<typeof AdminUserReadSchema>;
export type AdminUserPatch = z.infer<typeof AdminUserPatchSchema>;
export type AdminBandMeta = z.infer<typeof AdminBandMetaSchema>;
export type AdminHubRead = z.infer<typeof AdminHubReadSchema>;
export type AdminHubUnclaimResponse = z.infer<typeof AdminHubUnclaimResponseSchema>;
export type AdminOtaDispatchRequest = z.infer<typeof AdminOtaDispatchRequestSchema>;
export type AdminOtaDispatchResponse = z.infer<typeof AdminOtaDispatchResponseSchema>;
