import { z } from "zod";

export const LUMO_CRITICAL_CHANNEL_ID = "lumo_critical" as const;
export const LUMO_CRITICAL_VIBRATION_PATTERN = [0, 500, 250, 500, 250, 500] as const;
export const IOS_CRITICAL_INTERRUPTION_LEVEL = "timeSensitive" as const;

export const IncidentPushDataSchema = z.object({
  incident_id: z.coerce.number().int().positive(),
  household_id: z.coerce.number().int().positive(),
  incident_type: z.string().min(1),
  severity: z.string().min(1),
  status: z.string().min(1),
  occurred_at: z.string().min(1),
});

export type IncidentPushData = z.infer<typeof IncidentPushDataSchema>;

export function extractIncidentNotificationData(raw: unknown): IncidentPushData | null {
  const parsed = IncidentPushDataSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function buildCriticalLocalNotificationContent(
  title: string,
  body: string,
  data: Record<string, unknown> = {}
) {
  return {
    title,
    body,
    sound: "default" as const,
    interruptionLevel: IOS_CRITICAL_INTERRUPTION_LEVEL,
    data,
  };
}
