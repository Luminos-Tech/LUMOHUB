"use client";

import React, { useMemo } from "react";
import clsx from "clsx";
import { WEEKDAY_BITS, type ScheduleRead, type ScheduleType } from "@lumohub/family-shared";

interface ScheduleDayStripProps {
  schedules: ScheduleRead[];
  timezone: string;
  selectedBit: number | null;
  onSelectBit: (bit: number | null) => void;
}

const DOT_TONE_CLASS: Record<ScheduleType, string> = {
  morning_greeting: "bg-warm",
  medicine: "bg-danger",
  checkin_prompt: "bg-safe",
  evening_care: "bg-plum",
  custom: "bg-accent",
};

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
}: ScheduleDayStripProps) {
  const days = useMemo(() => getWeekDaysMeta(timezone), [timezone]);

  return (
    <section className="space-y-1.5">
      {selectedBit !== null ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onSelectBit(null)}
            className="text-xs font-semibold text-accent-ink hover:underline"
          >
            Hiện tất cả
          </button>
        </div>
      ) : null}

      <div className="lumo-group p-1.5 grid grid-cols-7 gap-1">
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
                "lumo-pressable min-h-[52px] rounded-2xl py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 transition-colors",
                active
                  ? "bg-accent text-on-accent"
                  : day.isToday
                    ? "bg-accent-soft text-accent-ink"
                    : "text-ink-secondary hover:bg-bg-muted"
              )}
            >
              <span className="text-[10px] font-semibold leading-none">{day.label}</span>
              <span className="text-sm font-bold tabular-nums leading-tight">{day.dayNum}</span>
              <span className="h-1 flex items-center justify-center gap-0.5" aria-hidden="true">
                {dotClasses.map((cls, i) => (
                  <span
                    key={i}
                    className={clsx("h-1 w-1 rounded-full", active ? "bg-on-accent" : cls)}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
