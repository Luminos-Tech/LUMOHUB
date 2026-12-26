import { WEEKDAY_BITS } from "../schemas/care.ts";

export type MobilityGroup = "independent" | "rehab" | "assisted";

export const MOBILITY_OPTIONS: readonly { value: MobilityGroup; label: string }[] = [
  { value: "independent", label: "Tự đi lại vững" },
  { value: "rehab", label: "Đang phục hồi vận động" },
  { value: "assisted", label: "Cần hỗ trợ đi lại" },
];

export const MOBILITY_SHORT_OPTIONS: readonly { value: MobilityGroup; label: string }[] = [
  { value: "independent", label: "Đi lại vững" },
  { value: "rehab", label: "Đang phục hồi" },
  { value: "assisted", label: "Cần hỗ trợ" },
];

export function formatTimeHHMM(
  iso: string | null | undefined,
  timeZone = "Asia/Ho_Chi_Minh"
): string {
  if (!iso) return "--:--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--";
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone,
    }).format(date);
  } catch {
    return date.toTimeString().slice(0, 5);
  }
}

export function formatShortDate(
  isoDate: string | null | undefined,
  timeZone = "Asia/Ho_Chi_Minh"
): string {
  if (!isoDate) return "";
  const parsed = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00Z` : isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      timeZone,
    }).format(parsed);
  } catch {
    return isoDate;
  }
}

const WEEKDAY_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;

export function getShortWeekdayVi(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return "--";
  return WEEKDAY_VI[parsed.getUTCDay()] ?? "--";
}

export function formatDurationSec(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function incidentLabelVi(incidentType: string): string {
  switch (incidentType) {
    case "critical_fall":
      return "Phát hiện nghi ngờ té ngã";
    case "soft_fall":
      return "Cảnh báo va chạm nhẹ";
    case "sos_button":
      return "Ba mẹ vừa nhấn giữ nút SOS";
    case "abnormal_silence":
      return "Chưa thấy sinh hoạt quá ngưỡng";
    case "hub_offline":
      return "LUMO Hub mất kết nối";
    case "hub_power_lost":
      return "Nhà mất điện AC, Hub dùng pin";
    case "band_battery_low":
      return "Pin LUMO Band dưới 20%";
    default:
      return "Cảnh báo an toàn gia đình";
  }
}

export function describeActivityTrendVi(activityMinutesToday: number, stepsToday: number): string {
  if (stepsToday <= 0 && activityMinutesToday <= 0) {
    return "Chưa ghi nhận bước chân mới trong ngày.";
  }
  if (activityMinutesToday >= 30) {
    return "Nhịp vận động trong ngày ổn định.";
  }
  return "Có ghi nhận vận động nhẹ trong ngày.";
}

export function wearModeLabelVi(wearMode: "wrist_band" | "chest_pendant"): string {
  return wearMode === "chest_pendant" ? "Đeo cổ" : "Đeo tay";
}

export function resolveHubAudioCodec(
  capabilities?: readonly string[] | null
): "pcm_16k" | "pcm_24k" {
  return capabilities?.includes("audio_16k") && !capabilities?.includes("audio_24k")
    ? "pcm_16k"
    : "pcm_24k";
}

export function formatBandRssiVi(rssiDbm: number | null | undefined): string {
  if (typeof rssiDbm === "number" && Number.isFinite(rssiDbm)) {
    return `RSSI ${rssiDbm} dBm`;
  }
  return "Tín hiệu ở gần";
}

export function resolveSuggestedBandSlot(
  suggestedSlot: 1 | 2 | null | undefined,
  occupiedSlots: readonly number[]
): 1 | 2 {
  const occupied1 = occupiedSlots.includes(1);
  const occupied2 = occupiedSlots.includes(2);
  if (suggestedSlot === 1 || suggestedSlot === 2) {
    if (suggestedSlot === 1 && !occupied1) return 1;
    if (suggestedSlot === 2 && !occupied2) return 2;
    if (!occupied1) return 1;
    if (!occupied2) return 2;
    return suggestedSlot;
  }
  return occupied1 && !occupied2 ? 2 : 1;
}

export function formatDaysMaskVi(mask: number): string {
  if (mask === 127) return "Hằng ngày";
  if (mask === 31) return "Thứ 2 – Thứ 6";
  if (mask === 96) return "Cuối tuần";
  const active = WEEKDAY_BITS.filter((d) => (mask & d.bit) !== 0).map((d) => d.label);
  return active.length > 0 ? active.join(", ") : "Hằng ngày";
}

export function mobilityGroupLabelVi(group: MobilityGroup): string {
  switch (group) {
    case "rehab":
      return "Đang phục hồi vận động";
    case "assisted":
      return "Cần hỗ trợ đi lại";
    default:
      return "Tự đi lại vững";
  }
}

export function wifiSignalLabelVi(
  connectionType: "wifi" | "lte_4g",
  rssiDbm: number | null | undefined
): string {
  if (connectionType === "lte_4g") return "4G LTE";
  if (typeof rssiDbm !== "number") return "Wi-Fi";
  if (rssiDbm >= -62) return "Wi-Fi ổn định";
  if (rssiDbm >= -75) return "Wi-Fi trung bình";
  return "Wi-Fi sóng yếu";
}

export function formatOfflineElapsedVi(
  iso: string | null | undefined,
  nowMs = Date.now()
): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const diffMin = Math.max(1, Math.floor((nowMs - ts) / 60_000));
  if (diffMin < 60) return `${diffMin}p`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}g`;
  return `${Math.floor(diffHours / 24)}n`;
}

export function initialsFromName(name: string | null | undefined): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "L";
  const first = parts[0] ?? "";
  const last = parts[parts.length - 1] ?? "";
  if (parts.length === 1) return first.slice(0, 1).toUpperCase();
  return `${first.slice(0, 1)}${last.slice(0, 1)}`.toUpperCase();
}

export function formatSessionNetworkVi(ipPrefix: string | null | undefined): string {
  const raw = ipPrefix?.trim();
  if (!raw) return "Mạng nội bộ";
  if (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd)/i.test(raw)) {
    return "Mạng nội bộ";
  }
  return raw;
}
