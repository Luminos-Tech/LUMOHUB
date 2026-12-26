import { isHubHeartbeatStale } from "../schemas/device.ts";
import type { OverviewResponse } from "../schemas/household.ts";
import { formatTimeHHMM } from "./format.ts";

export type HubHeroTone = "safe" | "warn" | "danger" | "offline";
export type HeroDialTone = "offline" | "safe" | "warn" | "danger" | "accent" | "power";

const BAND_DAILY_STEP_GOAL = 3000;

export function resolveHubHeroTone(
  overview: OverviewResponse | null | undefined,
  nowMs: number = Date.now()
): HubHeroTone {
  if (!overview) return "offline";
  if (overview.active_incident) {
    return overview.active_incident.status === "checking" ? "warn" : "danger";
  }
  const hub = overview.hub;
  if (!hub || !hub.is_online || isHubHeartbeatStale(hub.last_heartbeat_at, nowMs)) {
    return "offline";
  }
  return overview.today_checkin ? "safe" : "warn";
}

export function buildHeroStatusViewModel(
  overview: OverviewResponse,
  nowMs: number = Date.now()
) {
  const tz = overview.household.timezone;
  const hub = overview.hub;
  const checkin = overview.today_checkin;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));
  const hubStale = Boolean(hub && !hubOnline);

  let tone: HubHeroTone = "offline";
  let badgeLabel = "Chưa ghép Hub";
  let headline = "Chưa ghép LUMO Hub";
  let subline = "Quét mã QR dưới đáy Hub để bắt đầu.";

  if (overview.active_incident) {
    tone = overview.active_incident.status === "checking" ? "warn" : "danger";
    badgeLabel = overview.active_incident.status === "checking" ? "Đang kiểm tra" : "Cần kiểm tra";
    headline = "Cảnh báo an toàn";
    subline = `Lúc ${formatTimeHHMM(overview.active_incident.occurred_at, tz)}`;
  } else if (!hub) {
    tone = "offline";
  } else if (hubStale) {
    tone = "offline";
    badgeLabel = "Hub ngoại tuyến";
    headline = hub.last_heartbeat_at
      ? `Hub ngoại tuyến · ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
      : "Hub chưa kết nối";
    subline = "Kiểm tra điện hoặc Wi-Fi tại nhà.";
  } else if (checkin) {
    tone = "safe";
    badgeLabel = "Bình an";
    headline = `Đã điểm danh · ${formatTimeHHMM(checkin.first_checkin_at, tz)}`;
    subline = checkin.source === "hub_button" ? "Nút trên LUMO Hub" : "Giọng nói LUMO";
  } else {
    tone = "warn";
    badgeLabel = "Chờ điểm danh";
    headline = "Chưa điểm danh hôm nay";
    subline = hub.last_heartbeat_at
      ? `Hub trực tuyến · ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
      : "Hub trực tuyến";
  }

  const weekDots = checkin?.week_dots ?? [];
  const checkedDays = weekDots.filter((d) => d.checked_in).length;
  const checkinDialTone: HeroDialTone =
    weekDots.length === 0 || checkedDays === 0 ? "offline" : checkedDays >= 5 ? "safe" : "warn";

  const bands = overview.bands;
  const totalSteps = bands.reduce((acc, b) => acc + (b.steps_today || 0), 0);
  const totalActiveMin = bands.reduce((acc, b) => acc + (b.activity_minutes_today || 0), 0);
  const movementDialPct = bands.length > 0
    ? Math.min(100, (totalSteps / (BAND_DAILY_STEP_GOAL * bands.length)) * 100)
    : null;
  const movementDialTone: HeroDialTone =
    bands.length === 0 || totalSteps === 0 ? "offline" : "accent";

  const minBandBatt = bands
    .map((b) => b.battery_pct)
    .filter((v): v is number => typeof v === "number")
    .sort((a, b) => a - b)[0];
  const powerPct = hub?.battery_pct ?? minBandBatt ?? null;
  const powerTone: HeroDialTone =
    !hub || powerPct === null || !hubOnline
      ? "offline"
      : powerPct < 20
        ? "danger"
        : !hub.is_charging_ac
          ? "warn"
          : "power";

  return {
    tz,
    hub,
    hubOnline,
    tone,
    badgeLabel,
    headline,
    subline,
    weekDots,
    checkedDays,
    checkinDialTone,
    bands,
    totalSteps,
    totalActiveMin,
    movementDialPct,
    movementDialTone,
    powerPct,
    powerTone,
  };
}

export type HeroStatusViewModel = ReturnType<typeof buildHeroStatusViewModel>;
