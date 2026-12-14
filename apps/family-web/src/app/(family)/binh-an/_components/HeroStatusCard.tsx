"use client";

import { useNowTick } from "@/lib/use-now-tick";
import React, { useState } from "react";
import clsx from "clsx";
import { BatteryCharging, BatteryWarning, MicOff } from "lucide-react";
import { isHubHeartbeatStale, OverviewResponse } from "@lumohub/family-shared";
import { formatTimeHHMM } from "@/lib/format";
import { BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";
import { type DialTone, TelemetryDial } from "@/app/(family)/binh-an/_components/TelemetryDial";
import { WeeklyConsistencyChart } from "@/app/(family)/binh-an/_components/WeeklyConsistencyChart";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  onOpenHubSheet: () => void;
  onOpenBandSheet: () => void;
}

const BAND_DAILY_STEP_GOAL = 3000;

export function HeroStatusCard({
  overview,
  onOpenHubSheet,
  onOpenBandSheet,
}: HeroStatusCardProps) {
  const nowMs = useNowTick();
  const [weekModalOpen, setWeekModalOpen] = useState(false);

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

  const statusDotCls =
    tone === "safe"
      ? "bg-safe-ink"
      : tone === "warn"
        ? "bg-warn-ink"
        : tone === "danger"
          ? "bg-danger-ink"
          : "bg-offline";

  return (
    <section className="py-1 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {overview.active_incident ? (
          <>
            <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
            <span className="text-xs font-semibold text-ink-secondary">{overview.household.name}</span>
          </>
        ) : (
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink-secondary">
            <span aria-hidden="true" className={clsx("h-2 w-2 rounded-full shrink-0", statusDotCls)} />
            <span>{overview.household.name}</span>
          </span>
        )}
      </div>

      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug text-balance">{headline}</h1>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">{subline}</p>
      </div>

      <div className="lumo-group p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-3 gap-1 sm:gap-2">
          <TelemetryDial
            title="Bình An"
            valueText={weekDots.length > 0 ? `${checkedDays}/${weekDots.length}` : "--"}
            subtitle={weekDots.length > 0 ? (checkedDays >= 5 ? "Đều · 7 ngày" : "7 ngày qua") : "Chưa có"}
            progressPct={weekDots.length > 0 ? (checkedDays / weekDots.length) * 100 : null}
            tone={checkinDialTone}
            ariaLabel={`Nhịp điểm danh 7 ngày: ${checkedDays} trên ${weekDots.length || 7} ngày`}
            onClick={weekDots.length > 0 ? () => setWeekModalOpen(true) : undefined}
          />
          <TelemetryDial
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
            title="Nguồn Hub"
            valueText={powerPct !== null ? `${powerPct}%` : "--"}
            subtitle={
              !hub
                ? "Chưa ghép"
                : !hubOnline
                  ? "Chưa kết nối"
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
          <div className="flex flex-wrap gap-2 pt-3 border-t border-border">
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
              <span className="inline-flex items-center gap-1.5 rounded-full bg-bg-muted px-3 py-1 text-xs font-semibold text-ink-secondary">
                <MicOff aria-hidden="true" className="h-3.5 w-3.5 text-offline shrink-0" />
                <span>Mic Hub đang tắt</span>
              </span>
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
