"use client";

import { useNowTick } from "@/lib/use-now-tick";
import React, { useState } from "react";
import { BatteryCharging, BatteryWarning, MicOff } from "lucide-react";
import clsx from "clsx";
import { ElderRead, isHubHeartbeatStale, OverviewResponse } from "@lumohub/family-shared";
import { formatTimeHHMM } from "@/lib/format";
import { useFamilyStore } from "@/store/family-store";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { HeroQuickDock } from "@/app/(family)/binh-an/_components/HeroQuickDock";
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
  const nowMs = useNowTick();
  const [weekModalOpen, setWeekModalOpen] = useState(false);
  const households = useFamilyStore((s) => s.households);
  const activeHouseholdId = useFamilyStore((s) => s.activeHouseholdId);


  const currentHousehold = households.find((h) => h.id === activeHouseholdId);
  const tz = overview.household.timezone;
  const hub = overview.hub;
  const checkin = overview.today_checkin;
  const hubOnline = Boolean(hub && hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs));
  const hubStale = Boolean(hub && !hubOnline);

  let tone: BadgeTone = "offline";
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
  const checkinDialTone: DialTone =
    weekDots.length === 0 || checkedDays === 0 ? "offline" : checkedDays >= 5 ? "safe" : "warn";

  const bands = overview.bands;
  const totalSteps = bands.reduce((acc, b) => acc + (b.steps_today || 0), 0);
  const totalActiveMin = bands.reduce((acc, b) => acc + (b.activity_minutes_today || 0), 0);
  const movementDialPct = bands.length > 0 ? Math.min(100, (totalSteps / (BAND_DAILY_STEP_GOAL * bands.length)) * 100) : null;
  const movementDialTone: DialTone =
    bands.length === 0 || totalSteps === 0 ? "offline" : "accent";

  const minBandBatt = bands
    .map((b) => b.battery_pct)
    .filter((v): v is number => typeof v === "number")
    .sort((a, b) => a - b)[0];
  const powerPct = hub?.battery_pct ?? minBandBatt ?? null;
  const powerTone: DialTone =
    !hub || powerPct === null || !hubOnline
      ? "offline"
      : powerPct < 20
        ? "danger"
        : !hub.is_charging_ac
          ? "warn"
          : "power";

  const callableElders = elders.filter((e) => Boolean(e.phone?.trim())).slice(0, 2);
  const neighborPhone = currentHousehold?.neighbor_phone?.trim();
  const neighborName = currentHousehold?.neighbor_name?.trim() || "hàng xóm";

  const heroClass =
    tone === "safe"
      ? "lumo-hero-dark lumo-hero-dark-safe"
      : tone === "warn"
        ? "lumo-hero-dark lumo-hero-dark-warn"
        : tone === "danger"
          ? "lumo-hero-dark lumo-hero-dark-danger"
          : "lumo-hero-dark lumo-hero-dark-offline";

  return (
    <section className={clsx("relative overflow-hidden p-4 sm:p-5 space-y-4", heroClass)}>
      <HeroWaveBg />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
        <span className="rounded-full bg-hero-tray px-2.5 py-1 text-xs font-semibold text-hero-subtext">
          {overview.household.name}
        </span>
      </div>

      <div className="relative z-10 space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold text-hero-text leading-snug text-balance">{headline}</h1>
        <p className="text-sm text-hero-subtext leading-relaxed text-pretty">{subline}</p>
      </div>

      <div className="relative z-10 grid grid-cols-3 gap-1 sm:gap-2 py-0.5">
        <TelemetryDial
          onDark
          title="Bình An"
          valueText={weekDots.length > 0 ? `${checkedDays}/${weekDots.length}` : "--"}
          subtitle={weekDots.length > 0 ? (checkedDays >= 5 ? "Đều · 7 ngày" : "7 ngày qua") : "Chưa có"}
          progressPct={weekDots.length > 0 ? (checkedDays / weekDots.length) * 100 : null}
          tone={checkinDialTone}
          ariaLabel={`Nhịp điểm danh 7 ngày: ${checkedDays} trên ${weekDots.length || 7} ngày`}
          onClick={weekDots.length > 0 ? () => setWeekModalOpen(true) : undefined}
        />
        <TelemetryDial
          onDark
          title="Vận Động"
          valueText={bands.length > 0 ? totalSteps.toLocaleString("vi-VN") : "--"}
          unit={bands.length > 0 ? "bước" : undefined}
          subtitle={bands.length > 0 ? `${totalActiveMin}p · ${Math.round(movementDialPct ?? 0)}%` : "Chưa ghép"}
          progressPct={movementDialPct}
          tone={movementDialTone}
          ariaLabel={bands.length > 0 ? `Vận động hôm nay: ${totalSteps} bước` : "Chưa ghép LUMO Band"}
          onClick={hub ? onOpenBandSheet : undefined}
        />
        <TelemetryDial
          onDark
          title="Nguồn Hub"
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
          ariaLabel={powerPct !== null ? `Pin LUMO Hub ${powerPct}%` : "Chưa có dữ liệu pin Hub"}
          onClick={onOpenHubSheet}
        />
      </div>

      {hub && (!hub.is_charging_ac || hub.mic_muted_hw) ? (
        <div className="relative z-10 flex flex-wrap gap-2">
          {!hub.is_charging_ac ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warn-soft px-3 py-1 text-xs font-semibold text-warn-ink">
              {hub.battery_pct !== null && hub.battery_pct < 25 ? (
                <BatteryWarning aria-hidden="true" className="h-3.5 w-3.5 text-warn-ink shrink-0" />
              ) : (
                <BatteryCharging aria-hidden="true" className="h-3.5 w-3.5 text-warn-ink shrink-0" />
              )}
              <span>
                Mất điện AC{hub.battery_pct !== null ? ` · Pin ${hub.battery_pct}%` : ""}
              </span>
            </span>
          ) : null}
          {hub.mic_muted_hw ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-hero-tray px-3 py-1 text-xs font-semibold text-hero-text">
              <MicOff aria-hidden="true" className="h-3.5 w-3.5 text-hero-subtext shrink-0" />
              <span>Mic Hub đang tắt</span>
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="relative z-10">
        <HeroQuickDock
          hasHub={Boolean(hub)}
          hubStale={hubStale}
          callableElder={callableElders[0]}
          neighborPhone={neighborPhone}
          neighborName={neighborName}
          onSpeakClick={onSpeakClick}
          onOpenHubSheet={onOpenHubSheet}
        />
      </div>

      <WeeklyConsistencyChart
        onDark
        weekDots={weekDots}
        timezone={tz}
        modalOpen={weekModalOpen}
        onModalOpenChange={setWeekModalOpen}
      />
    </section>
  );
}
