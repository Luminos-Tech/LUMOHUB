import type { ScheduleRead } from "../schemas/care.ts";

function safeZone(timeZone?: string): string {
  const candidate = timeZone || "Asia/Ho_Chi_Minh";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: candidate }).format(0);
    return candidate;
  } catch {
    return "Asia/Ho_Chi_Minh";
  }
}

export function formatLocalDateIso(date: Date | number, timeZone?: string): string {
  const zone = safeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function addDaysIso(dateIso: string, deltaDays: number): string {
  const [y = 1970, m = 1, d = 1] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function weekdayBitForDateIso(dateIso: string): number {
  const [y = 1970, m = 1, d = 1] = dateIso.split("-").map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const monFirst = (utcDay + 6) % 7;
  return 1 << monFirst;
}

export function scheduleAppliesOnDate(
  item: Pick<ScheduleRead, "is_enabled" | "days_mask" | "scheduled_date">,
  dateIso: string
): boolean {
  if (!item.is_enabled) return false;
  if (item.scheduled_date) return item.scheduled_date === dateIso;
  return (item.days_mask & weekdayBitForDateIso(dateIso)) !== 0;
}

export function selectNextSchedule(
  items: readonly ScheduleRead[],
  timeZone: string,
  nowMs: number
): ScheduleRead | null {
  const zone = safeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(nowMs);
  const hour = parts.find((item) => item.type === "hour")?.value ?? "00";
  const minute = parts.find((item) => item.type === "minute")?.value ?? "00";
  const time = `${hour}:${minute}`;
  const todayIso = formatLocalDateIso(nowMs, zone);
  const enabled = items
    .filter((item) => item.is_enabled)
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  for (let day = 0; day <= 7; day++) {
    const dateIso = addDaysIso(todayIso, day);
    const next = enabled.find(
      (item) =>
        scheduleAppliesOnDate(item, dateIso) &&
        !(day === 0 && item.completed_date === todayIso) &&
        (day > 0 || item.time_of_day.slice(0, 5) >= time)
    );
    if (next) return next;
  }

  const futureOneOffs = enabled
    .filter((item) => item.scheduled_date && item.scheduled_date > todayIso)
    .sort((a, b) =>
      `${a.scheduled_date} ${a.time_of_day}`.localeCompare(`${b.scheduled_date} ${b.time_of_day}`)
    );
  return futureOneOffs[0] ?? null;
}
