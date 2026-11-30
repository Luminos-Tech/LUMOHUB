"use client";

import React, { useEffect, useState } from "react";
import {
  BatteryCharging,
  BatteryWarning,
  MessageSquareHeart,
  MicOff,
  Phone,
  ShieldAlert,
} from "lucide-react";
import clsx from "clsx";
import { ElderRead, isHubHeartbeatStale, OverviewResponse } from "@lumohub/family-shared";
import { formatTimeHHMM } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";
import { BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { type DialTone, TelemetryDial } from "@/app/(family)/binh-an/_components/TelemetryDial";
import { WeeklyConsistencyChart } from "@/app/(family)/binh-an/_components/WeeklyConsistencyChart";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  elders: ElderRead[];
  onSpeakClick: () => void;
  onOpenHubSheet: () => void;
  onOpenBandSheet: () => void;
}

const BAND_DAILY_STEP_GOAL = 3000;

export function HeroStatusCard({
  overview,
  elders,
  onSpeakClick,
  onOpenHubSheet,
  onOpenBandSheet,
}: HeroStatusCardProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [weekModalOpen, setWeekModalOpen] = useState(false);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const currentHousehold = households.find((h) => h.id === activeHouseholdId);
  const tz = overview.household.timezone;
  const hub = overview.hub;
  const checkin = overview.today_checkin;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));
  const hubStale = Boolean(hub && !hubOnline);

  let tone: BadgeTone = "offline";
  let badgeLabel = "Chưa kết nối Hub";
  let headline = "Kết nối LUMO Hub để theo dõi bình an cùng ba mẹ";
  let subline = "Chạm Ghép nối thiết bị để quét tem QR dưới đáy Hub.";

  if (overview.active_incident) {
    tone = overview.active_incident.status === "checking" ? "warn" : "danger";
    badgeLabel = overview.active_incident.status === "checking" ? "Đang gọi kiểm tra" : "Cần kiểm tra ngay";
    headline = "Gia đình đang xử lý một cảnh báo an toàn";
    subline = `Ghi nhận lúc ${formatTimeHHMM(overview.active_incident.occurred_at, tz)}.`;
  } else if (!hub) {
    tone = "offline";
  } else if (hubStale) {
    tone = "offline";
    badgeLabel = "Hub ngoại tuyến";
    headline = hub.last_heartbeat_at
      ? `Mất kết nối từ ${formatTimeHHMM(hub.last_heartbeat_at, tz)}`
      : "LUMO Hub chưa gửi tín hiệu kết nối";
    subline = "Không hiển thị trạng thái bình an khi Hub mất liên lạc quá 5 phút.";
  } else if (checkin) {
    tone = "safe";
    badgeLabel = "Hôm nay bình an";
    headline = `Nhà ba mẹ vừa điểm danh lúc ${formatTimeHHMM(checkin.first_checkin_at, tz)}`;
    subline =
      checkin.source === "hub_button"
        ? "Ba mẹ đã bấm nút trung tâm trên LUMO Hub."
        : "Ba mẹ vừa trò chuyện bằng giọng nói với LUMO.";
  } else {
    tone = "warn";
    badgeLabel = "Chờ điểm danh hôm nay";
    headline = "Chưa thấy ba mẹ điểm danh trong ngày hôm nay";
    subline = hub.last_heartbeat_at
      ? `LUMO Hub đang trực tuyến · Cập nhật lúc ${formatTimeHHMM(hub.last_heartbeat_at, tz)}.`
      : "LUMO Hub đang trực tuyến.";
  }

  const weekDots = checkin?.week_dots ?? [];
  const checkedDays = weekDots.filter((d) => d.checked_in).length;
  const checkinDialTone: DialTone =
    weekDots.length === 0 ? "offline" : checkedDays >= 5 ? "safe" : checkedDays >= 2 ? "accent" : "warn";

  const bands = overview.bands;
  const totalSteps = bands.reduce((acc, b) => acc + (b.steps_today || 0), 0);
  const totalActiveMin = bands.reduce((acc, b) => acc + (b.activity_minutes_today || 0), 0);
  const movementDialPct = bands.length > 0 ? Math.min(100, (totalSteps / (BAND_DAILY_STEP_GOAL * bands.length)) * 100) : null;
  const movementDialTone: DialTone =
    bands.length === 0 ? "offline" : totalSteps >= 2000 ? "safe" : totalSteps > 0 ? "accent" : "offline";

  const minBandBatt = bands
    .map((b) => b.battery_pct)
    .filter((v): v is number => typeof v === "number")
    .sort((a, b) => a - b)[0];
  const powerPct = hub?.battery_pct ?? minBandBatt ?? null;
  const powerTone: DialTone =
    !hub || powerPct === null
      ? "offline"
      : !hubOnline
        ? "offline"
        : powerPct < 20
          ? "danger"
          : !hub.is_charging_ac
            ? "warn"
            : "safe";

  const callableElders = elders.filter((e) => Boolean(e.phone?.trim())).slice(0, 2);
  const neighborPhone = currentHousehold?.neighbor_phone?.trim();
  const neighborName = currentHousehold?.neighbor_name?.trim() || "hàng xóm";

  return (
    <section className="lumo-card lumo-hero-ambient overflow-hidden p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
        <span className="text-xs font-semibold text-ink-muted">{overview.household.name}</span>
      </div>

      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug text-balance">{headline}</h1>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">{subline}</p>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <TelemetryDial
          title="Bình An"
          valueText={weekDots.length > 0 ? `${checkedDays}/${weekDots.length}` : "--"}
          subtitle={weekDots.length > 0 ? "7 ngày qua" : "Chưa có"}
          progressPct={weekDots.length > 0 ? (checkedDays / weekDots.length) * 100 : null}
          tone={checkinDialTone}
          ariaLabel={`Nhịp điểm danh 7 ngày: ${checkedDays} trên ${weekDots.length || 7} ngày`}
          onClick={weekDots.length > 0 ? () => setWeekModalOpen(true) : undefined}
        />
        <TelemetryDial
          title="Vận Động"
          valueText={bands.length > 0 ? totalSteps.toLocaleString("vi-VN") : "--"}
          unit={bands.length > 0 ? "bước" : undefined}
          subtitle={bands.length > 0 ? `${totalActiveMin} phút` : "Chưa ghép"}
          progressPct={movementDialPct}
          tone={movementDialTone}
          ariaLabel={bands.length > 0 ? `Vận động hôm nay: ${totalSteps} bước` : "Chưa ghép LUMO Band"}
          onClick={hub ? onOpenBandSheet : undefined}
        />
        <TelemetryDial
          title="Pin & Hub"
          valueText={powerPct !== null ? `${powerPct}%` : "--"}
          subtitle={
            !hub
              ? "Chưa ghép"
              : !hubOnline
                ? "Ngoại tuyến"
                : hub.is_charging_ac
                  ? "Cắm điện"
                  : "Pin dự phòng"
          }
          progressPct={powerPct}
          tone={powerTone}
          ariaLabel={powerPct !== null ? `Pin Hub ${powerPct}%` : "Chưa có dữ liệu pin Hub"}
          onClick={onOpenHubSheet}
        />
      </div>

      {hub && (!hub.is_charging_ac || hub.mic_muted_hw) ? (
        <div className="flex flex-wrap gap-2">
          {!hub.is_charging_ac ? (
            <span className="inline-flex items-center gap-1.5 rounded-subcard border border-warn/35 bg-warn-soft px-3 py-1.5 text-xs font-semibold text-ink">
              {hub.battery_pct !== null && hub.battery_pct < 25 ? (
                <BatteryWarning aria-hidden="true" className="h-3.5 w-3.5 text-warn-ink shrink-0" />
              ) : (
                <BatteryCharging aria-hidden="true" className="h-3.5 w-3.5 text-warn-ink shrink-0" />
              )}
              <span>
                Nhà đang mất điện · Hub dùng pin dự phòng
                {hub.battery_pct !== null ? ` (${hub.battery_pct}%)` : ""}
              </span>
            </span>
          ) : null}
          {hub.mic_muted_hw ? (
            <span className="inline-flex items-center gap-1.5 rounded-subcard border border-border bg-offline-soft px-3 py-1.5 text-xs font-semibold text-ink">
              <MicOff aria-hidden="true" className="h-3.5 w-3.5 text-ink-secondary shrink-0" />
              <span>Công tắc mic trên Hub đang tắt</span>
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
        {hub ? (
          <TouchButton size="md" className="w-full sm:w-auto whitespace-nowrap" onClick={onSpeakClick}>
            <MessageSquareHeart aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Gửi lời hỏi thăm về Hub</span>
          </TouchButton>
        ) : (
          <TouchButton size="md" className="w-full sm:w-auto whitespace-nowrap" onClick={onOpenHubSheet}>
            Ghép nối LUMO Hub ngay
          </TouchButton>
        )}

        {callableElders.length > 0 || (hubStale && neighborPhone) ? (
          <div className={clsx("flex flex-wrap items-center gap-2")}>
            {callableElders.map((elder) => (
              <a
                key={elder.id}
                href={`tel:${elder.phone?.trim()}`}
                className="lumo-pressable min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-btn border border-border bg-surface-elevated px-3.5 py-2 text-sm font-semibold text-ink hover:bg-bg-muted whitespace-nowrap"
              >
                <Phone aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
                <span className="truncate">Gọi {elder.display_name}</span>
              </a>
            ))}
            {hubStale && neighborPhone ? (
              <a
                href={`tel:${neighborPhone}`}
                className="lumo-pressable min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-btn border border-warn/40 bg-warn-soft px-3.5 py-2 text-sm font-semibold text-ink hover:opacity-90 whitespace-nowrap"
              >
                <ShieldAlert aria-hidden="true" className="h-4 w-4 text-warn-ink shrink-0" />
                <span className="truncate">Nhờ {neighborName}</span>
              </a>
            ) : null}
          </div>
        ) : null}
      </div>

      <WeeklyConsistencyChart
        weekDots={weekDots}
        timezone={tz}
        modalOpen={weekModalOpen}
        onModalOpenChange={setWeekModalOpen}
      />
    </section>
  );
}
