"use client";

import React from "react";
import clsx from "clsx";
import { CalendarDays, Clock } from "lucide-react";
import { WEEKDAY_BITS } from "@lumohub/family-shared";
import { formatDaysMaskVi } from "@/lib/format";

interface ScheduleDateTimeFieldProps {
  mode: "date" | "repeat";
  onChangeMode: (mode: "date" | "repeat") => void;
  scheduledDate: string;
  onChangeScheduledDate: (dateIso: string) => void;
  timeOfDay: string;
  onChangeTimeOfDay: (hhmm: string) => void;
  daysMask: number;
  onToggleDayBit: (bit: number) => void;
}

export function ScheduleDateTimeField({
  mode,
  onChangeMode,
  scheduledDate,
  onChangeScheduledDate,
  timeOfDay,
  onChangeTimeOfDay,
  daysMask,
  onToggleDayBit,
}: ScheduleDateTimeFieldProps) {
  return (
    <div className="py-3 flex items-start gap-3">
      <Clock aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0 mt-2.5" />
      <div className="flex-1 min-w-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-full bg-bg-muted p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => onChangeMode("date")}
              className={clsx(
                "min-h-[30px] rounded-full px-3 text-xs font-semibold transition-colors",
                mode === "date" ? "bg-surface text-ink shadow-sm" : "text-ink-secondary"
              )}
            >
              Một ngày
            </button>
            <button
              type="button"
              onClick={() => onChangeMode("repeat")}
              className={clsx(
                "min-h-[30px] rounded-full px-3 text-xs font-semibold transition-colors",
                mode === "repeat" ? "bg-surface text-ink shadow-sm" : "text-ink-secondary"
              )}
            >
              Lặp theo tuần
            </button>
          </div>

          <input
            id="sch-time"
            type="time"
            required
            aria-label="Giờ phát"
            value={timeOfDay}
            onChange={(e) => onChangeTimeOfDay(e.target.value)}
            className="min-h-[38px] rounded-subcard border border-border bg-surface px-3 text-sm font-bold tabular-nums text-ink"
          />
        </div>

        {mode === "date" ? (
          <div className="flex items-center gap-2">
            <CalendarDays aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
            <input
              id="sch-date"
              type="date"
              required
              aria-label="Chọn ngày nhắc"
              value={scheduledDate}
              onChange={(e) => onChangeScheduledDate(e.target.value)}
              className="flex-1 min-w-0 min-h-[38px] rounded-subcard border border-border bg-surface px-3 text-sm font-semibold tabular-nums text-ink"
            />
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-1">
              {WEEKDAY_BITS.map((d) => {
                const selected = (daysMask & d.bit) !== 0;
                return (
                  <button
                    key={d.label}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onToggleDayBit(d.bit)}
                    className={clsx(
                      "lumo-pressable h-9 w-9 rounded-full text-xs font-bold transition-colors",
                      selected ? "bg-accent text-on-accent" : "bg-bg-muted text-ink-muted hover:text-ink"
                    )}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] font-medium text-ink-muted">{formatDaysMaskVi(daysMask)}</p>
          </div>
        )}
      </div>
    </div>
  );
}
