import { z } from "zod";
import { hasValidPhoneDigits, PHONE_PATTERN } from "../utils/phone.ts";

export const ErrorDetailSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  request_id: z.string().min(1),
});

export const ErrorEnvelopeSchema = z.object({
  error: ErrorDetailSchema,
});

export const PlatformSchema = z.enum(["web", "ios", "android"]);

export const LoginRequestSchema = z.object({
  email: z.string().trim().email("Vui lòng nhập email hợp lệ."),
  password: z.string().min(1, "Vui lòng nhập mật khẩu.").max(1024),
  platform: PlatformSchema.default("web"),
  device_name: z.string().max(100).nullable().optional(),
});

export const RegisterRequestSchema = LoginRequestSchema.extend({
  password: z.string().min(8, "Mật khẩu cần tối thiểu 8 ký tự.").max(1024),
  full_name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập họ tên.")
    .max(120, "Họ tên tối đa 120 ký tự."),
});

export const RefreshRequestSchema = z.object({
  refresh_token: z.string().min(1).max(2048).nullable().optional(),
});

export const TokensResponseSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string().nullable().optional(),
  token_type: z.literal("bearer").default("bearer"),
});

export const BffSessionResultSchema = z.object({
  authenticated: z.literal(true),
});

export const WsTicketResponseSchema = z.object({
  ticket: z.string().min(1),
  expires_in: z.number().int().positive(),
});

export const WsAuthFrameSchema = z.object({
  type: z.literal("auth"),
  ticket: z.string().min(1).max(512),
});

export const AuthMeSchema = z.object({
  id: z.number().int().positive(),
  email: z.string().email(),
  full_name: z.string(),
  phone: z.string().nullable().optional(),
  role: z.string().optional(),
});

export const ProfileUpdateSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập họ và tên.")
    .max(120, "Họ và tên tối đa 120 ký tự."),
  phone: z
    .string()
    .trim()
    .max(20, "Số điện thoại tối đa 20 ký tự.")
    .refine(
      (v) => v === "" || (PHONE_PATTERN.test(v) && hasValidPhoneDigits(v)),
      "Số điện thoại phải gồm 6-15 chữ số."
    )
    .nullable()
    .optional(),
});

export const PasswordChangeRequestSchema = z.object({
  current_password: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại.").max(1024),
  new_password: z
    .string()
    .min(8, "Mật khẩu mới cần tối thiểu 8 ký tự.")
    .max(1024),
  revoke_other_sessions: z.boolean().default(true),
});

export const PasswordChangeResponseSchema = z.object({
  status: z.literal("ok"),
  revoked_sessions: z.number().int().nonnegative(),
});

export const SessionItemSchema = z.object({
  id: z.number().int().positive(),
  platform: PlatformSchema,
  device_name: z.string().nullable(),
  ip_prefix: z.string().nullable(),
  created_at: z.string(),
  expires_at: z.string(),
});

export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;
export type Platform = z.infer<typeof PlatformSchema>;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;
export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;
export type TokensResponse = z.infer<typeof TokensResponseSchema>;
export type BffSessionResult = z.infer<typeof BffSessionResultSchema>;
export type AuthResult = BffSessionResult | TokensResponse;
export type WsTicketResponse = z.infer<typeof WsTicketResponseSchema>;
export type WsAuthFrame = z.infer<typeof WsAuthFrameSchema>;
export type AuthMe = z.infer<typeof AuthMeSchema>;
export type ProfileUpdate = z.infer<typeof ProfileUpdateSchema>;
export type PasswordChangeRequest = z.infer<typeof PasswordChangeRequestSchema>;
export type PasswordChangeResponse = z.infer<typeof PasswordChangeResponseSchema>;
export type SessionItem = z.infer<typeof SessionItemSchema>;
