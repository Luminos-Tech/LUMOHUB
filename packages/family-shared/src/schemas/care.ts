import { z } from "zod";

export const PresetVoiceSlotSchema = z.enum(["greeting", "health", "checkin", "medicine"]);
export const VoiceSlotSchema = z
  .string()
  .regex(
    /^(greeting|health|checkin|medicine|custom_[a-z0-9]{4,12})$/,
    "Ô lời nhắn không hợp lệ."
  );
export const VoiceUploadSlotSchema = z.union([VoiceSlotSchema, z.literal("custom")]);
export const AudioCodecSchema = z.enum(["pcm_16k", "pcm_24k"]);

export function isCustomVoiceSlot(slotKey: string): boolean {
  return slotKey.startsWith("custom_");
}

export interface VoiceSlotMeta {
  slot_key: z.infer<typeof PresetVoiceSlotSchema>;
  order: string;
  label: string;
  defaultTitle: string;
  hint: string;
  samplePhrase: string;
  samplePhrases: readonly string[];
}

export const VOICE_SLOTS_ORDERED: readonly VoiceSlotMeta[] = [
  {
    slot_key: "greeting",
    order: "01",
    label: "Chào buổi sáng",
    defaultTitle: "01. Chào buổi sáng",
    hint: "Phát khi ba mẹ điểm danh buổi sáng.",
    samplePhrase: "Chúc ba mẹ ngày mới khỏe mạnh, nhớ ăn sáng đầy đủ nhé!",
    samplePhrases: [
      "Chúc ba mẹ ngày mới khỏe mạnh, nhớ ăn sáng đầy đủ nhé!",
      "Sáng nay trời mát, ba mẹ nhớ mặc thêm áo ấm khi ra sân nha.",
      "Con đi làm đây, chúc ba mẹ một ngày thật vui và bình an!",
    ],
  },
  {
    slot_key: "health",
    order: "02",
    label: "Hỏi thăm sức khỏe",
    defaultTitle: "02. Hỏi thăm sức khỏe",
    hint: "Nhắc đo huyết áp, uống nước, vận động.",
    samplePhrase: "Hôm nay ba mẹ thấy trong người thế nào, nhớ uống đủ nước nha.",
    samplePhrases: [
      "Hôm nay ba mẹ thấy trong người thế nào, nhớ uống đủ nước nha.",
      "Ba mẹ nhớ ngồi nghỉ một chút rồi đo huyết áp giúp con nhé.",
      "Trời trở gió rồi, ba mẹ giữ ấm cổ và đi đứng cẩn thận nha.",
    ],
  },
  {
    slot_key: "checkin",
    order: "03",
    label: "Nhắc điểm danh",
    defaultTitle: "03. Nhắc điểm danh",
    hint: "Mời ba mẹ bấm nút giữa trên LUMO Hub.",
    samplePhrase: "Ba mẹ nhớ bấm nút giữa trên Hub để cả nhà yên tâm nha!",
    samplePhrases: [
      "Ba mẹ nhớ bấm nút giữa trên Hub để cả nhà yên tâm nha!",
      "Ba mẹ ơi, chạm nhẹ nút tròn giữa Hub để báo tin cho con nhé.",
      "Đến giờ điểm danh rồi, ba mẹ bấm nút trên Hub giúp con nha.",
    ],
  },
  {
    slot_key: "medicine",
    order: "04",
    label: "Nhắc uống thuốc",
    defaultTitle: "04. Nhắc uống thuốc",
    hint: "Nhắc ba mẹ uống thuốc đúng giờ.",
    samplePhrase: "Đến giờ uống thuốc rồi, ba mẹ nhớ uống kèm nước ấm nhé!",
    samplePhrases: [
      "Đến giờ uống thuốc rồi, ba mẹ nhớ uống kèm nước ấm nhé!",
      "Ba mẹ ăn xong nhớ uống cữ thuốc hôm nay cho đều đặn nha.",
      "Con nhắc ba mẹ uống thuốc đúng giờ, tối con gọi điện về hỏi thăm.",
    ],
  },
] as const;

export const VoiceUploadSchema = z.object({
  slot_key: VoiceSlotSchema,
  title: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tiêu đề lời nhắn.")
    .max(100, "Tiêu đề tối đa 100 ký tự."),
});

export const VoiceReadSchema = VoiceUploadSchema.extend({
  id: z.number().int().positive(),
  audio_codec: AudioCodecSchema,
  duration_ms: z.number().int().min(500).max(30000),
  synced_to_hub_at: z.string().nullable(),
}).superRefine((val, ctx) => {
  if (val.audio_codec === "pcm_16k" && val.duration_ms > 15000) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Cấu hình Dev 4MB (16 kHz) hỗ trợ tối đa 15 giây mỗi lời nhắn.",
    });
  }
});

export const QuickVoiceSummarySchema = z.object({
  id: z.number().int().positive(),
  slot_key: VoiceSlotSchema,
  title: z.string(),
  synced: z.boolean(),
});

export const DeviceVoiceItemSchema = z.object({
  id: z.number().int().positive(),
  slot_key: VoiceSlotSchema,
  audio_codec: AudioCodecSchema,
  sha256: z.string().length(64),
  duration_ms: z.number().int().min(500).max(30000).optional(),
});

export const ScheduleTypeSchema = z.enum([
  "morning_greeting",
  "medicine",
  "checkin_prompt",
  "evening_care",
  "birthday",
  "custom",
]);

const HH_MM_REGEX = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

export const WEEKDAY_BITS = [
  { label: "T2", bit: 1 },
  { label: "T3", bit: 2 },
  { label: "T4", bit: 4 },
  { label: "T5", bit: 8 },
  { label: "T6", bit: 16 },
  { label: "T7", bit: 32 },
  { label: "CN", bit: 64 },
] as const;

const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const ScheduleCreateSchema = z.object({
  schedule_type: ScheduleTypeSchema,
  title: z.string().trim().min(1, "Vui lòng nhập tên lịch nhắc.").max(150),
  time_of_day: z.string().regex(HH_MM_REGEX, "Giờ nhắc phải đúng định dạng HH:MM."),
  days_mask: z.number().int().min(1).max(127).default(127),
  scheduled_date: z.string().regex(DATE_ISO_REGEX).nullable().optional(),
  voice_message_id: z.number().int().positive().nullable().optional(),
  tts_text: z.string().trim().max(300).nullable().optional(),
  is_enabled: z.boolean().default(true),
});

export const SchedulePatchSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  time_of_day: z.string().regex(HH_MM_REGEX).optional(),
  days_mask: z.number().int().min(1).max(127).optional(),
  scheduled_date: z.string().regex(DATE_ISO_REGEX).nullable().optional(),
  completed_date: z.string().regex(DATE_ISO_REGEX).nullable().optional(),
  voice_message_id: z.number().int().positive().nullable().optional(),
  tts_text: z.string().trim().max(300).nullable().optional(),
  is_enabled: z.boolean().optional(),
});

export const ScheduleReadSchema = ScheduleCreateSchema.extend({
  id: z.number().int().positive(),
  completed_date: z.string().regex(DATE_ISO_REGEX).nullable().optional(),
  last_triggered_at: z.string().nullable(),
});

export const WebPushCreateSchema = z.object({
  endpoint: z.string().min(1).max(512),
  keys: z.object({
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(128),
  }),
});

export const WebPushDeleteSchema = z.object({
  endpoint: z.string().min(1).max(512),
});

export const VapidPublicKeyResponseSchema = z.object({
  public_key: z.string().min(1).nullable(),
  enabled: z.boolean(),
});

export const MobileTokenCreateSchema = z.object({
  platform: z.enum(["ios", "android"]),
  push_token: z.string().min(1).max(1024),
  token_provider: z.enum(["expo", "fcm", "apns"]),
  device_name: z.string().max(100).nullable().optional(),
});

export const MobileTokenDeleteSchema = z.object({
  push_token: z.string().min(1).max(1024),
});

export const MobileTokenReadSchema = z.object({
  id: z.number().int().positive(),
  platform: z.enum(["ios", "android"]),
  token_provider: z.enum(["expo", "fcm", "apns"]),
  device_name: z.string().max(100).nullable().optional(),
  is_active: z.boolean(),
  status: z.literal("registered").default("registered"),
});

export type PresetVoiceSlot = z.infer<typeof PresetVoiceSlotSchema>;
export type VoiceSlot = z.infer<typeof VoiceSlotSchema>;
export type VoiceUploadSlot = z.infer<typeof VoiceUploadSlotSchema>;
export type AudioCodec = z.infer<typeof AudioCodecSchema>;
export type VoiceRead = z.infer<typeof VoiceReadSchema>;
export type QuickVoiceSummary = z.infer<typeof QuickVoiceSummarySchema>;
export type ScheduleType = z.infer<typeof ScheduleTypeSchema>;
export type ScheduleCreate = z.infer<typeof ScheduleCreateSchema>;
export type SchedulePatch = z.infer<typeof SchedulePatchSchema>;
export type ScheduleRead = z.infer<typeof ScheduleReadSchema>;
export type WebPushCreate = z.infer<typeof WebPushCreateSchema>;
export type WebPushDelete = z.infer<typeof WebPushDeleteSchema>;
export type VapidPublicKeyResponse = z.infer<typeof VapidPublicKeyResponseSchema>;
export type MobileTokenCreate = z.infer<typeof MobileTokenCreateSchema>;
export type MobileTokenDelete = z.infer<typeof MobileTokenDeleteSchema>;
export type MobileTokenRead = z.infer<typeof MobileTokenReadSchema>;
