"use client";

import React, { useMemo } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isBirthdayOnDate, scheduleAppliesOnDate, type ElderRead, type ScheduleRead } from "@lumohub/family-shared";

interface ScheduleMonthCalendarProps {
  monthYear: { year: number; month: number }; // 1-based month
  selectedDateIso: string;
  todayIso: string;
  schedules: ScheduleRead[];
  elders?: ElderRead[];
  onChangeMonth: (next: { year: number; month: number }) => void;
  onSelectDate: (dateIso: string) => void;
}

const WEEKDAY_HEADERS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

function toIsoDate(y: number, m1: number, d: number): string {
  const dt = new Date(Date.UTC(y, m1 - 1, d));
  const yy = String(dt.getUTCFullYear()).padStart(4, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function ScheduleMonthCalendar({
  monthYear,
  selectedDateIso,
  todayIso,
  schedules,
  elders = [],
  onChangeMonth,
  onSelectDate,
}: ScheduleMonthCalendarProps) {
  const { year, month } = monthYear;

  const cells = useMemo(() => {
    const firstUtcDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const startOffset = (firstUtcDay + 6) % 7; // Monday = 0
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const list: Array<{ iso: string; dayNum: number; inMonth: boolean; hasEvent: boolean; hasBirthday: boolean }> = [];
    for (let i = 0; i < totalCells; i++) {
      const dayDelta = i - startOffset + 1;
      const dt = new Date(Date.UTC(year, month - 1, dayDelta));
      const iso = toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      const inMonth = dt.getUTCMonth() + 1 === month && dt.getUTCFullYear() === year;
      const hasEvent = schedules.some((s) => scheduleAppliesOnDate(s, iso));
      const hasBirthday = elders.some((el) => isBirthdayOnDate(el.birth_date, iso));
      list.push({ iso, dayNum: dt.getUTCDate(), inMonth, hasEvent, hasBirthday });
    }
    return list;
  }, [year, month, schedules, elders]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
    onChangeMonth({ year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 });
  };

  const goToday = () => {
    const [yy = year, mm = month] = todayIso.split("-").map(Number);
    onChangeMonth({ year: yy, month: mm });
    onSelectDate(todayIso);
  };

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-bold text-ink">
          Tháng {month}, {year}
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Tháng trước"
            className="h-8 w-8 rounded-full inline-flex items-center justify-center text-ink-secondary hover:bg-bg-muted hover:text-ink transition-colors"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="min-h-[30px] px-2.5 rounded-full bg-bg-muted text-xs font-semibold text-ink-secondary hover:text-ink transition-colors"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Tháng sau"
            className="h-8 w-8 rounded-full inline-flex items-center justify-center text-ink-secondary hover:bg-bg-muted hover:text-ink transition-colors"
          >
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAY_HEADERS.map((label) => (
          <div key={label} className="pb-1.5 text-[11px] font-semibold text-ink-muted">
            {label}
          </div>
        ))}

        {cells.map((cell) => {
          const isSelected = cell.iso === selectedDateIso;
          const isToday = cell.iso === todayIso;
          return (
            <div key={cell.iso} className="flex flex-col items-center justify-center py-0.5">
              <button
                type="button"
                onClick={() => {
                  if (!cell.inMonth) {
                    const [yy = year, mm = month] = cell.iso.split("-").map(Number);
                    onChangeMonth({ year: yy, month: mm });
                  }
                  onSelectDate(cell.iso);
                }}
                aria-label={`Ngày ${cell.iso}`}
                aria-pressed={isSelected}
                className={clsx(
                  "lumo-pressable relative h-9 w-9 rounded-full flex flex-col items-center justify-center text-xs sm:text-[13px] tabular-nums transition-colors",
                  isSelected
                    ? "bg-accent text-on-accent font-bold shadow-sm"
                    : isToday
                      ? "ring-1 ring-accent text-accent-ink font-bold hover:bg-accent-soft/60"
                      : cell.inMonth
                        ? "text-ink font-medium hover:bg-bg-muted"
                        : "text-ink-muted/45 hover:bg-bg-muted/60"
                )}
              >
                <span>{cell.dayNum}</span>
                {cell.hasEvent || cell.hasBirthday ? (
                  <span aria-hidden="true" className="absolute bottom-1 flex items-center gap-0.5">
                    {cell.hasEvent ? (
                      <span
                        className={clsx(
                          "h-1 w-1 rounded-full",
                          isSelected ? "bg-on-accent" : "bg-accent"
                        )}
                      />
                    ) : null}
                    {cell.hasBirthday ? (
                      <span
                        className={clsx(
                          "h-1 w-1 rounded-full",
                          isSelected ? "bg-warm-pop" : "bg-warm"
                        )}
                      />
                    ) : null}
                  </span>
                ) : null}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
