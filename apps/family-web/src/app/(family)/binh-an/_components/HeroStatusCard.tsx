"use client";

import { useNowTick } from "@/hooks/useNowTick";
import React, { useState } from "react";
import clsx from "clsx";
import { BatteryCharging, BatteryWarning, MicOff } from "lucide-react";
import { buildHeroStatusViewModel, type OverviewResponse } from "@lumohub/family-shared";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { TelemetryDial } from "@/app/(family)/binh-an/_components/TelemetryDial";
import { WeeklyConsistencyChart } from "@/app/(family)/binh-an/_components/WeeklyConsistencyChart";

interface HeroStatusCardProps {
  overview: OverviewResponse;
  onOpenHubSheet: () => void;
  onOpenBandSheet: () => void;
}

export function HeroStatusCard({
  overview,
  onOpenHubSheet,
  onOpenBandSheet,
}: HeroStatusCardProps) {
  const nowMs = useNowTick();
  const [weekModalOpen, setWeekModalOpen] = useState(false);

  const {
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
  } = buildHeroStatusViewModel(overview, nowMs);

  const heroToneCls =
    tone === "safe"
      ? "lumo-hero-dark-safe"
      : tone === "warn"
        ? "lumo-hero-dark-warn"
        : tone === "danger"
          ? "lumo-hero-dark-danger"
          : "lumo-hero-dark-offline";

  const statusDotCls =
    tone === "safe"
      ? "bg-hero-safe"
      : tone === "warn"
        ? "bg-hero-warn"
        : tone === "danger"
          ? "bg-hero-danger"
          : "bg-hero-subtext";

  return (
    <section className={clsx("relative overflow-hidden p-4 sm:p-5 lumo-hero-dark", heroToneCls)}>
      <HeroWaveBg />
      <div className="relative z-10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {overview.active_incident ? (
            <>
              <StatusBadge tone={tone} label={badgeLabel} pulse={tone === "danger"} />
              <span className="inline-flex items-center gap-1.5 rounded-full lumo-hero-pill px-2.5 py-0.5 text-[11px] font-semibold text-hero-text">
                <span aria-hidden="true" className={clsx("h-2 w-2 rounded-full shrink-0", statusDotCls)} />
                <span className="truncate max-w-[180px]">{overview.household.name}</span>
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full lumo-hero-pill px-2.5 py-0.5 text-[11px] font-semibold text-hero-text">
              <span aria-hidden="true" className={clsx("h-2 w-2 rounded-full shrink-0", statusDotCls)} />
              <span className="truncate max-w-[200px]">{overview.household.name}</span>
            </span>
          )}
        </div>

        <div className="space-y-0.5">
          <h1 className="text-lg sm:text-[21px] font-bold text-hero-text leading-snug text-balance">{headline}</h1>
          <p className="text-xs sm:text-[13px] text-hero-subtext leading-snug text-pretty">{subline}</p>
        </div>

        <div className="pt-2.5 border-t lumo-hero-divider space-y-2.5">
          <div className="grid grid-cols-3 gap-1 sm:gap-2">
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
            <div className="flex flex-wrap gap-2 pt-3 border-t lumo-hero-divider">
              {!hub.is_charging_ac ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-hero-tray border lumo-hero-divider px-3 py-1 text-xs font-semibold text-hero-warn">
                  {hub.battery_pct !== null && hub.battery_pct < 25 ? (
                    <BatteryWarning aria-hidden="true" className="h-3.5 w-3.5 text-hero-warn shrink-0" />
                  ) : (
                    <BatteryCharging aria-hidden="true" className="h-3.5 w-3.5 text-hero-warn shrink-0" />
                  )}
                  <span>
                    Mất điện AC{hub.battery_pct !== null ? ` · Pin ${hub.battery_pct}%` : ""}
                  </span>
                </span>
              ) : null}
              {hub.mic_muted_hw ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-hero-tray border lumo-hero-divider px-3 py-1 text-xs font-semibold text-hero-subtext">
                  <MicOff aria-hidden="true" className="h-3.5 w-3.5 text-hero-subtext shrink-0" />
                  <span>Mic Hub đang tắt</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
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
