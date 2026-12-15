"use client";

import React from "react";
import clsx from "clsx";
import { Check, Mic, Plus, Power, Volume2 } from "lucide-react";
import { scheduleAppliesOnDate, type ScheduleRead } from "@lumohub/family-shared";
import { formatDaysMaskVi, formatShortDate } from "@/lib/format";

interface DayChecklistCardProps {
  selectedDateIso: string;
  todayIso: string;
  schedules: ScheduleRead[];
  voiceTitleById: Map<number, string>;
  busyId: number | null;
  onAdd: () => void;
  onEdit: (item: ScheduleRead) => void;
  onToggleComplete: (item: ScheduleRead, targetDate: string | null) => Promise<void>;
  onToggleEnable: (item: ScheduleRead) => Promise<void>;
}

export function DayChecklistCard({
  selectedDateIso,
  todayIso,
  schedules,
  voiceTitleById,
  busyId,
  onAdd,
  onEdit,
  onToggleComplete,
  onToggleEnable,
}: DayChecklistCardProps) {
  const dayItems = schedules
    .filter((s) => scheduleAppliesOnDate(s, selectedDateIso))
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  const disabledItems = schedules
    .filter((s) => !s.is_enabled && (!s.scheduled_date || s.scheduled_date === selectedDateIso))
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  const headerTitle =
    selectedDateIso === todayIso
      ? "Lịch nhắc hôm nay"
      : `Lịch ngày ${formatShortDate(selectedDateIso)}`;

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-ink truncate">{headerTitle}</h2>
          <span className="text-xs sm:text-sm font-semibold text-ink-muted tabular-nums">
            ({dayItems.length})
          </span>
        </div>

        <button
          type="button"
          onClick={onAdd}
          aria-label="Thêm lịch nhắc mới"
          title="Thêm lịch nhắc"
          className="lumo-pressable h-9 w-9 rounded-full bg-accent-soft text-accent-ink hover:bg-accent hover:text-on-accent flex items-center justify-center transition-colors shrink-0"
        >
          <Plus aria-hidden="true" className="h-4 w-4 stroke-[2.5]" />
        </button>
      </div>

      {dayItems.length === 0 ? (
        <div className="py-6 text-center space-y-2.5">
          <p className="text-sm text-ink-secondary">Chưa có lịch nhắc nào trong ngày này.</p>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3.5 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent hover:text-on-accent transition-colors"
          >
            <Plus aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Thêm lịch</span>
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {dayItems.map((item) => {
            const isDone = item.completed_date === selectedDateIso;
            const voiceTitle = item.voice_message_id ? voiceTitleById.get(item.voice_message_id) : null;
            const cadenceText = item.scheduled_date
              ? `Ngày ${formatShortDate(item.scheduled_date)}`
              : formatDaysMaskVi(item.days_mask);
            return (
              <li key={item.id} className="py-3 first:pt-1 last:pb-1 flex items-start gap-3">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  aria-label={`Đánh dấu "${item.title}" ${isDone ? "chưa xong" : "đã xong"}`}
                  disabled={busyId === item.id}
                  onClick={() => void onToggleComplete(item, isDone ? null : selectedDateIso)}
                  className="mt-0.5 shrink-0 disabled:opacity-50"
                >
                  <span
                    className={clsx(
                      "h-5 w-5 rounded-[6px] border flex items-center justify-center transition-colors",
                      isDone
                        ? "bg-safe border-safe text-on-accent"
                        : "border-border-strong bg-surface hover:border-accent"
                    )}
                  >
                    {isDone ? <Check aria-hidden="true" className="h-3.5 w-3.5 stroke-[2.5]" /> : null}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  className="min-w-0 flex-1 flex items-start justify-between gap-3 text-left hover:opacity-80 transition-opacity"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={clsx(
                        "text-sm leading-snug break-words",
                        isDone ? "line-through text-ink-muted" : "font-semibold text-ink"
                      )}
                    >
                      {item.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                      <span>{cadenceText}</span>
                      <span className="inline-flex items-center gap-1">
                        {item.voice_message_id ? (
                          <Mic aria-hidden="true" className="h-3 w-3 text-safe-ink" />
                        ) : (
                          <Volume2 aria-hidden="true" className="h-3 w-3 text-accent-ink" />
                        )}
                        <span className="truncate max-w-[140px]">{voiceTitle ?? "Giọng LUMO"}</span>
                      </span>
                    </div>
                  </div>

                  <span
                    className={clsx(
                      "text-xs sm:text-[13px] tabular-nums shrink-0 pt-0.5",
                      isDone ? "text-ink-muted" : "font-semibold text-accent-ink"
                    )}
                  >
                    {item.time_of_day}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {disabledItems.length > 0 ? (
        <div className="pt-3 border-t border-border space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Đang tạm tắt ({disabledItems.length})
          </p>
          <ul className="divide-y divide-border/70">
            {disabledItems.map((item) => (
              <li key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  className="min-w-0 flex-1 text-left text-ink-muted hover:text-ink truncate"
                >
                  <span className="tabular-nums font-semibold mr-2">{item.time_of_day}</span>
                  <span>{item.title}</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  aria-label={`Bật lại lịch ${item.title}`}
                  onClick={() => void onToggleEnable(item)}
                  className="h-7 px-2.5 rounded-full bg-bg-muted text-[11px] font-semibold text-accent-ink hover:bg-accent-soft inline-flex items-center gap-1 shrink-0"
                >
                  <Power aria-hidden="true" className="h-3 w-3" />
                  <span>Bật</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
