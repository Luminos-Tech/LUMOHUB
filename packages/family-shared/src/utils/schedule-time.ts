import type { ScheduleRead } from "../schemas/care.ts";

export type HubScheduleStatus = "done" | "upcoming" | "missed" | "scheduled";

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

export function formatLocalTimeHHMM(date: Date | number, timeZone?: string): string {
  const zone = safeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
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

export function wasScheduleTriggeredOnDate(
  item: Pick<ScheduleRead, "last_triggered_at">,
  dateIso: string,
  timeZone?: string
): boolean {
  if (!item.last_triggered_at) return false;
  const ts = Date.parse(item.last_triggered_at);
  if (Number.isNaN(ts)) return false;
  return formatLocalDateIso(ts, timeZone) === dateIso;
}

export function getHubScheduleStatus(
  item: Pick<ScheduleRead, "time_of_day" | "last_triggered_at">,
  dateIso: string,
  todayIso: string,
  nowHHMM: string,
  timeZone?: string
): HubScheduleStatus {
  if (wasScheduleTriggeredOnDate(item, dateIso, timeZone)) return "done";
  if (dateIso === todayIso) {
    return item.time_of_day.slice(0, 5) >= nowHHMM ? "upcoming" : "missed";
  }
  return "scheduled";
}

export function selectNextSchedule(
  items: readonly ScheduleRead[],
  timeZone: string,
  nowMs: number
): ScheduleRead | null {
  const zone = safeZone(timeZone);
  const time = formatLocalTimeHHMM(nowMs, zone);
  const todayIso = formatLocalDateIso(nowMs, zone);
  const enabled = items
    .filter((item) => item.is_enabled)
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  for (let day = 0; day <= 7; day++) {
    const dateIso = addDaysIso(todayIso, day);
    const next = enabled.find(
      (item) =>
        scheduleAppliesOnDate(item, dateIso) &&
        !(day === 0 && wasScheduleTriggeredOnDate(item, todayIso, zone)) &&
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

export function isBirthdayOnDate(birthDateIso: string | null | undefined, dateIso: string): boolean {
  if (!birthDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso) || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    return false;
  }
  const [, bm, bd] = birthDateIso.split("-").map(Number);
  const [ty, tm, td] = dateIso.split("-").map(Number);
  if (!bm || !bd || !ty || !tm || !td) return false;
  const isLeap = (ty % 4 === 0 && ty % 100 !== 0) || ty % 400 === 0;
  const targetDay = bm === 2 && bd === 29 && !isLeap ? 28 : bd;
  return tm === bm && td === targetDay;
}

export function getTurningAge(birthDateIso: string | null | undefined, dateIso: string): number | null {
  if (!birthDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso) || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    return null;
  }
  const age = Number(dateIso.slice(0, 4)) - Number(birthDateIso.slice(0, 4));
  return age > 0 && age <= 130 ? age : null;
}

export function formatBirthDateVi(birthDateIso: string | null | undefined): string {
  if (!birthDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso)) return "";
  const [y, m, d] = birthDateIso.split("-");
  return `${d}/${m}/${y}`;
}
