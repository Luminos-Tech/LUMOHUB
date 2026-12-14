"use client";

import React, { useMemo } from "react";
import clsx from "clsx";
import { Mic, Plus, Volume2 } from "lucide-react";
import { type ScheduleRead, type ScheduleType } from "@lumohub/family-shared";
import { formatDaysMaskVi } from "@/lib/format";
import {
  getCalendarWeekInZone,
  getScheduleHourRange,
  layoutDaySchedules,
} from "@/app/(family)/lich-nhac/_components/schedule-calendar-utils";

interface ScheduleCalendarGridProps {
  schedules: ScheduleRead[];
  timezone: string;
  activeDayBit: number;
  nowMs: number;
  voiceTitleById: Map<number, string>;
  onSelectDayBit: (bit: number) => void;
  onQuickAdd: (timeOfDay: string, daysMask: number) => void;
  onEdit: (item: ScheduleRead) => void;
}

const ROW_PX = 54;

const EVENT_TONE: Record<ScheduleType, string> = {
  morning_greeting: "bg-warm-soft border-l-warm text-warm-ink",
  medicine: "bg-danger-soft border-l-danger text-danger-ink",
  checkin_prompt: "bg-safe-soft border-l-safe text-safe-ink",
  evening_care: "bg-plum-soft border-l-plum text-plum-ink",
  custom: "bg-accent-soft border-l-accent text-accent-ink",
};

export function ScheduleCalendarGrid({
  schedules,
  timezone,
  activeDayBit,
  nowMs,
  voiceTitleById,
  onSelectDayBit,
  onQuickAdd,
  onEdit,
}: ScheduleCalendarGridProps) {
  const { weekDays, nowMinutes } = useMemo(() => getCalendarWeekInZone(timezone, nowMs), [timezone, nowMs]);
  const { startHour, hours } = useMemo(() => getScheduleHourRange(schedules), [schedules]);
  const totalHeight = hours.length * ROW_PX;
  const nowTop = ((nowMinutes - startHour * 60) / 60) * ROW_PX;
  const showNowLine = nowMinutes >= startHour * 60 && nowTop <= totalHeight;
  const selectedDayMeta = weekDays.find((d) => d.bit === activeDayBit) ?? weekDays[0];
  const mobilePlaced = useMemo(
    () => layoutDaySchedules(schedules.filter((s) => (s.days_mask & selectedDayMeta.bit) !== 0)),
    [schedules, selectedDayMeta.bit]
  );

  return (
    <section className="lumo-group overflow-hidden">
      <div className="hidden md:grid grid-cols-[52px_repeat(7,minmax(0,1fr))] border-b border-border bg-surface-elevated/60">
        <div className="py-2.5 text-center text-[10px] font-semibold text-ink-muted">GMT+7</div>
        {weekDays.map((day) => {
          const isSelected = day.bit === activeDayBit;
          return (
            <button
              key={day.bit}
              type="button"
              onClick={() => onSelectDayBit(day.bit)}
              className="py-2 px-1 flex flex-col items-center gap-0.5 border-l border-border hover:bg-bg-muted/50 transition-colors"
            >
              <span className={clsx("text-[10px] font-bold uppercase", day.isToday ? "text-accent-ink" : "text-ink-muted")}>
                {day.label}
              </span>
              <span
                className={clsx(
                  "h-7 w-7 rounded-full inline-flex items-center justify-center text-xs font-bold tabular-nums",
                  day.isToday
                    ? "bg-accent text-on-accent"
                    : isSelected
                      ? "bg-accent-soft text-accent-ink"
                      : "text-ink"
                )}
              >
                {day.dayNum}
              </span>
            </button>
          );
        })}
      </div>

      <div className="hidden md:block max-h-[540px] overflow-y-auto">
        <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] relative" style={{ height: totalHeight }}>
          <div className="relative bg-surface">
            {hours.map((h) => (
              <div key={h} style={{ height: ROW_PX }} className="pr-2 text-right -translate-y-2 first:translate-y-0.5">
                <span className="text-[10.5px] font-semibold text-ink-muted tabular-nums">
                  {String(h).padStart(2, "0")}:00
                </span>
              </div>
            ))}
          </div>

          {weekDays.map((day) => {
            const placed = layoutDaySchedules(schedules.filter((s) => (s.days_mask & day.bit) !== 0));
            return (
              <div key={day.bit} className="relative border-l border-border">
                {hours.map((h) => {
                  const hhmm = `${String(h).padStart(2, "0")}:00`;
                  return (
                    <button
                      key={h}
                      type="button"
                      aria-label={`Thêm lịch ${day.label} lúc ${hhmm}`}
                      onClick={() => onQuickAdd(hhmm, day.bit)}
                      style={{ height: ROW_PX }}
                      className="group w-full block border-b border-border/70 text-left hover:bg-accent-soft/30 transition-colors relative"
                    >
                      <span className="opacity-0 group-hover:opacity-100 absolute inset-x-1 top-1 inline-flex items-center gap-0.5 text-[10px] font-semibold text-accent-ink">
                        <Plus aria-hidden="true" className="h-3 w-3" />
                        <span>{hhmm}</span>
                      </span>
                    </button>
                  );
                })}

                {day.isToday && showNowLine ? (
                  <div
                    aria-hidden="true"
                    style={{ top: nowTop }}
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                  >
                    <span className="h-2 w-2 -ml-1 rounded-full bg-danger shrink-0" />
                    <span className="h-[2px] flex-1 bg-danger" />
                  </div>
                ) : null}

                {placed.map(({ item, minutes, col, cols }) => {
                  const top = Math.max(2, ((minutes - startHour * 60) / 60) * ROW_PX);
                  const widthPct = 100 / cols;
                  const leftPct = col * widthPct;
                  const toneCls = EVENT_TONE[item.schedule_type] ?? EVENT_TONE.custom;
                  return (
                    <button
                      key={`${day.bit}-${item.id}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(item);
                      }}
                      title={`${item.time_of_day} · ${item.title} (${formatDaysMaskVi(item.days_mask)})`}
                      style={{
                        top,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        height: 46,
                      }}
                      className={clsx(
                        "lumo-pressable absolute z-10 rounded-lg border-l-[3px] px-1.5 py-1 text-left shadow-sm overflow-hidden flex flex-col justify-center",
                        toneCls,
                        !item.is_enabled && "opacity-50"
                      )}
                    >
                      <span className="flex items-center gap-1 text-[10px] font-bold tabular-nums leading-none">
                        <span>{item.time_of_day}</span>
                        {item.voice_message_id ? <Mic aria-hidden="true" className="h-2.5 w-2.5 shrink-0" /> : null}
                      </span>
                      <span className={clsx("text-[11px] font-semibold truncate leading-tight mt-0.5", !item.is_enabled && "line-through")}>
                        {item.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className="md:hidden max-h-[480px] overflow-y-auto">
        <div className="grid grid-cols-[50px_minmax(0,1fr)] relative" style={{ height: totalHeight }}>
          <div className="relative bg-surface">
            {hours.map((h) => (
              <div key={h} style={{ height: ROW_PX }} className="pr-2 text-right -translate-y-2 first:translate-y-0.5">
                <span className="text-[10.5px] font-semibold text-ink-muted tabular-nums">
                  {String(h).padStart(2, "0")}:00
                </span>
              </div>
            ))}
          </div>

          <div className="relative border-l border-border">
            {hours.map((h) => {
              const hhmm = `${String(h).padStart(2, "0")}:00`;
              return (
                <button
                  key={h}
                  type="button"
                  aria-label={`Thêm lịch ${selectedDayMeta.label} lúc ${hhmm}`}
                  onClick={() => onQuickAdd(hhmm, selectedDayMeta.bit)}
                  style={{ height: ROW_PX }}
                  className="w-full block border-b border-border/70 hover:bg-accent-soft/30 transition-colors"
                />
              );
            })}

            {selectedDayMeta.isToday && showNowLine ? (
              <div aria-hidden="true" style={{ top: nowTop }} className="pointer-events-none absolute inset-x-0 z-20 flex items-center">
                <span className="h-2 w-2 -ml-1 rounded-full bg-danger shrink-0" />
                <span className="h-[2px] flex-1 bg-danger" />
              </div>
            ) : null}

            {mobilePlaced.map(({ item, minutes, col, cols }) => {
              const top = Math.max(2, ((minutes - startHour * 60) / 60) * ROW_PX);
              const widthPct = 100 / cols;
              const leftPct = col * widthPct;
              const toneCls = EVENT_TONE[item.schedule_type] ?? EVENT_TONE.custom;
              const srcLabel = item.voice_message_id ? (voiceTitleById.get(item.voice_message_id) ?? "Bản thu") : "Giọng LUMO";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(item);
                  }}
                  style={{
                    top,
                    left: `calc(${leftPct}% + 3px)`,
                    width: `calc(${widthPct}% - 6px)`,
                    height: 46,
                  }}
                  className={clsx(
                    "lumo-pressable absolute z-10 rounded-xl border-l-[3px] px-2.5 py-1 text-left shadow-sm overflow-hidden flex flex-col justify-center",
                    toneCls,
                    !item.is_enabled && "opacity-50"
                  )}
                >
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold tabular-nums leading-none">
                    <span>{item.time_of_day}</span>
                    <span className="inline-flex items-center gap-1 opacity-80 truncate">
                      {item.voice_message_id ? <Mic aria-hidden="true" className="h-3 w-3 shrink-0" /> : <Volume2 aria-hidden="true" className="h-3 w-3 shrink-0" />}
                      <span className="truncate">{srcLabel}</span>
                    </span>
                  </div>
                  <p className={clsx("text-xs font-semibold truncate mt-0.5", !item.is_enabled && "line-through")}>{item.title}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
