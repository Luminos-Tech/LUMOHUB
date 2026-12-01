import type { ScheduleRead } from "../schemas/care.ts";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function selectNextSchedule(items: readonly ScheduleRead[], timeZone: string, nowMs: number): ScheduleRead | null {
  const format = (zone: string) => new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(nowMs);
  let parts;
  try {
    parts = format(timeZone);
  } catch {
    parts = format("Asia/Ho_Chi_Minh");
  }
  const today = Math.max(0, WEEKDAYS.indexOf(parts.find((item) => item.type === "weekday")?.value ?? ""));
  const hour = parts.find((item) => item.type === "hour")?.value ?? "00";
  const minute = parts.find((item) => item.type === "minute")?.value ?? "00";
  const time = `${hour}:${minute}`;
  const enabled = items.filter((item) => item.is_enabled).sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
  for (let day = 0; day <= 7; day++) {
    const mask = 1 << ((today + day) % 7);
    const next = enabled.find((item) => (item.days_mask & mask) !== 0 && (day > 0 || item.time_of_day.slice(0, 5) >= time));
    if (next) return next;
  }
  return null;
}
