"use client";

import React, { useMemo } from "react";
import clsx from "clsx";
import { WEEKDAY_BITS, type ScheduleRead, type ScheduleType } from "@lumohub/family-shared";

export type SchedulePeriod = "all" | "morning" | "afternoon" | "evening";

interface ScheduleDayStripProps {
  schedules: ScheduleRead[];
  timezone: string;
  selectedBit: number | null;
  onSelectBit: (bit: number | null) => void;
  period: SchedulePeriod;
  onChangePeriod: (next: SchedulePeriod) => void;
  periodCounts: Record<SchedulePeriod, number>;
}

const DOT_TONE_CLASS: Record<ScheduleType, string> = {
  morning_greeting: "bg-warm",
  medicine: "bg-danger",
  checkin_prompt: "bg-safe",
  evening_care: "bg-plum",
  custom: "bg-accent",
};

const PERIOD_PILLS: readonly { key: SchedulePeriod; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "morning", label: "Sáng" },
  { key: "afternoon", label: "Trưa" },
  { key: "evening", label: "Tối" },
];

function getWeekDaysMeta(timeZone: string) {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  let d = now.getDate();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    y = Number(parts.find((p) => p.type === "year")?.value ?? y);
    m = Number(parts.find((p) => p.type === "month")?.value ?? m);
    d = Number(parts.find((p) => p.type === "day")?.value ?? d);
  } catch {
    // Fallback to local clock date
  }
  const todayUtc = new Date(Date.UTC(y, m - 1, d));
  const monOffset = (todayUtc.getUTCDay() + 6) % 7;
  return WEEKDAY_BITS.map((wb, idx) => {
    const dt = new Date(todayUtc);
    dt.setUTCDate(todayUtc.getUTCDate() - monOffset + idx);
    return {
      ...wb,
      dayNum: dt.getUTCDate(),
      isToday: idx === monOffset,
    };
  });
}

export function ScheduleDayStrip({
  schedules,
  timezone,
  selectedBit,
  onSelectBit,
  period,
  onChangePeriod,
  periodCounts,
}: ScheduleDayStripProps) {
  const days = useMemo(() => getWeekDaysMeta(timezone), [timezone]);

  return (
    <section className="space-y-2.5">
      <div className="lumo-card p-2.5 sm:p-3">
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {days.map((day) => {
            const active = selectedBit === day.bit;
            const daySchedules = schedules.filter(
              (s) => s.is_enabled && (s.days_mask & day.bit) !== 0
            );
            const dotClasses = Array.from(
              new Set(daySchedules.map((s) => DOT_TONE_CLASS[s.schedule_type] ?? "bg-accent"))
            ).slice(0, 3);

            return (
              <button
                key={day.bit}
                type="button"
                aria-pressed={active}
                aria-label={`Lọc lịch ${day.label} ngày ${day.dayNum}`}
                onClick={() => onSelectBit(active ? null : day.bit)}
                className={clsx(
                  "lumo-pressable min-h-[62px] rounded-full py-2 px-1 flex flex-col items-center justify-center gap-1 transition-colors",
                  active
                    ? "bg-hero-surface text-hero-text"
                    : day.isToday
                      ? "bg-accent-soft text-accent-ink"
                      : "text-ink-secondary hover:bg-bg-muted"
                )}
              >
                <span className={clsx("text-[10.5px] font-semibold leading-none", active ? "text-hero-subtext" : "")}>
                  {day.label}
                </span>
                <span className="text-sm font-bold tabular-nums leading-none">{day.dayNum}</span>
                <span className="h-1.5 flex items-center justify-center gap-0.5" aria-hidden="true">
                  {dotClasses.map((cls, i) => (
                    <span
                      key={i}
                      className={clsx("h-1.5 w-1.5 rounded-full", active ? "bg-warm-pop" : cls)}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lọc theo buổi trong ngày">
        {PERIOD_PILLS.map((p) => {
          const active = period === p.key;
          const count = periodCounts[p.key];
          return (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangePeriod(p.key)}
              className={clsx(
                "lumo-pressable min-h-[36px] inline-flex items-center gap-1.5 rounded-full pl-3 pr-2 py-1 text-xs font-semibold transition-colors",
                active
                  ? "bg-hero-surface text-hero-text"
                  : "bg-surface text-ink-secondary hover:bg-bg-muted"
              )}
            >
              <span>{p.label}</span>
              <span
                className={clsx(
                  "h-5 min-w-[20px] px-1.5 rounded-full inline-flex items-center justify-center text-[11px] font-bold tabular-nums",
                  active
                    ? "bg-warm-pop text-warm-pop-ink"
                    : "bg-bg-muted text-ink-muted"
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
