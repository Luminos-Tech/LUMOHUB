import { WEEKDAY_BITS, type ScheduleRead } from "@lumohub/family-shared";

export function parseScheduleMinutes(hhmm: string): number {
  const [hhStr, mmStr] = hhmm.split(":");
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return 8 * 60;
  return Math.max(0, Math.min(23 * 60 + 59, hh * 60 + mm));
}

export function getCalendarWeekInZone(timeZone: string, nowMs: number) {
  let y = new Date(nowMs).getFullYear();
  let m = new Date(nowMs).getMonth() + 1;
  let d = new Date(nowMs).getDate();
  let h = new Date(nowMs).getHours();
  let min = new Date(nowMs).getMinutes();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(nowMs);
    y = Number(parts.find((p) => p.type === "year")?.value ?? y);
    m = Number(parts.find((p) => p.type === "month")?.value ?? m);
    d = Number(parts.find((p) => p.type === "day")?.value ?? d);
    h = Number(parts.find((p) => p.type === "hour")?.value ?? h);
    min = Number(parts.find((p) => p.type === "minute")?.value ?? min);
  } catch {
    // Fallback to device clock
  }
  const todayUtc = new Date(Date.UTC(y, m - 1, d));
  const monOffset = (todayUtc.getUTCDay() + 6) % 7;
  const weekDays = WEEKDAY_BITS.map((wb, idx) => {
    const dt = new Date(todayUtc);
    dt.setUTCDate(todayUtc.getUTCDate() - monOffset + idx);
    return { ...wb, dayNum: dt.getUTCDate(), isToday: idx === monOffset };
  });
  return {
    weekDays,
    todayBit: WEEKDAY_BITS[monOffset]?.bit ?? 1,
    monthLabel: `Tháng ${m}, ${y}`,
    nowMinutes: h * 60 + min,
  };
}

export function getScheduleHourRange(schedules: readonly ScheduleRead[]) {
  let minH = 6;
  let maxH = 22;
  for (const s of schedules) {
    const h = Math.floor(parseScheduleMinutes(s.time_of_day) / 60);
    if (h < minH) minH = h;
    if (h > maxH) maxH = h;
  }
  const hours: number[] = [];
  for (let h = minH; h <= Math.min(23, maxH + 1); h += 1) hours.push(h);
  return { startHour: minH, hours };
}

export interface PlacedScheduleItem {
  item: ScheduleRead;
  minutes: number;
  col: number;
  cols: number;
}

export function layoutDaySchedules(daySchedules: readonly ScheduleRead[]): PlacedScheduleItem[] {
  const sorted = daySchedules
    .slice()
    .map((item) => ({ item, minutes: parseScheduleMinutes(item.time_of_day) }))
    .sort((a, b) => a.minutes - b.minutes);

  const clusters: Array<Array<{ item: ScheduleRead; minutes: number }>> = [];
  for (const entry of sorted) {
    const lastCluster = clusters[clusters.length - 1];
    if (lastCluster && entry.minutes - lastCluster[lastCluster.length - 1].minutes < 45) {
      lastCluster.push(entry);
    } else {
      clusters.push([entry]);
    }
  }

  const placed: PlacedScheduleItem[] = [];
  for (const cluster of clusters) {
    const cols = Math.min(3, cluster.length);
    cluster.forEach((entry, idx) => {
      placed.push({ item: entry.item, minutes: entry.minutes, col: idx % cols, cols });
    });
  }
  return placed;
}
