"use client";

import React from "react";
import clsx from "clsx";
import { Cake, CheckCircle2, CircleDashed, Clock, Mic, Plus, Power, Volume2 } from "lucide-react";
import {
  formatLocalTimeHHMM,
  getHubScheduleStatus,
  getTurningAge,
  isBirthdayOnDate,
  scheduleAppliesOnDate,
  type ElderRead,
  type ScheduleRead,
} from "@lumohub/family-shared";
import { formatDaysMaskVi, formatShortDate } from "@/lib/format";

interface DayChecklistCardProps {
  selectedDateIso: string;
  todayIso: string;
  timezone: string;
  schedules: ScheduleRead[];
  elders: ElderRead[];
  voiceTitleById: Map<number, string>;
  busyId: number | null;
  onAdd: () => void;
  onEdit: (item: ScheduleRead) => void;
  onCreateBirthdayWish: (elder: ElderRead) => void;
  onToggleEnable: (item: ScheduleRead) => Promise<void>;
}

export function DayChecklistCard({
  selectedDateIso,
  todayIso,
  timezone,
  schedules,
  elders,
  voiceTitleById,
  busyId,
  onAdd,
  onEdit,
  onCreateBirthdayWish,
  onToggleEnable,
}: DayChecklistCardProps) {
  const nowHHMM = formatLocalTimeHHMM(Date.now(), timezone);
  const dayItems = schedules
    .filter((s) => scheduleAppliesOnDate(s, selectedDateIso))
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  const birthdays = elders.filter((el) => isBirthdayOnDate(el.birth_date, selectedDateIso));
  const disabledItems = schedules
    .filter((s) => !s.is_enabled && (!s.scheduled_date || s.scheduled_date === selectedDateIso))
    .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

  let firstUpcomingId: number | null = null;
  if (selectedDateIso === todayIso) {
    for (const item of dayItems) {
      if (getHubScheduleStatus(item, selectedDateIso, todayIso, nowHHMM, timezone) === "upcoming") {
        firstUpcomingId = item.id;
        break;
      }
    }
  }

  const headerTitle =
    selectedDateIso === todayIso
      ? "Lịch nhắc hôm nay"
      : `Lịch ngày ${formatShortDate(selectedDateIso)}`;

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-ink truncate">{headerTitle}</h2>
          <span className="text-xs sm:text-sm font-semibold text-ink-muted tabular-nums whitespace-nowrap">
            ({dayItems.length + birthdays.length})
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

      {dayItems.length === 0 && birthdays.length === 0 ? (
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
          {birthdays.map((el) => {
            const age = getTurningAge(el.birth_date, selectedDateIso);
            const hasWish = dayItems.some(
              (s) =>
                s.schedule_type === "birthday" ||
                s.title.toLowerCase().includes(el.display_name.trim().toLowerCase())
            );
            return (
              <li key={`bday-${el.id}`} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                <div className="min-w-0 flex items-start gap-2.5">
                  <Cake aria-hidden="true" className="mt-0.5 h-4 w-4 text-warm-ink shrink-0" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-ink leading-snug">
                      Sinh nhật {el.display_name}{age ? ` (${age} tuổi)` : ""}
                    </p>
                    <p className="text-[11px] text-ink-muted">Báo về điện thoại lúc 08:00</p>
                  </div>
                </div>
                {hasWish ? (
                  <span className="rounded-full bg-safe-soft px-2.5 py-0.5 text-[11px] font-semibold text-safe-ink whitespace-nowrap shrink-0">
                    Đã đặt lời chúc
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onCreateBirthdayWish(el)}
                    className="lumo-pressable min-h-[30px] rounded-full bg-warm-soft px-2.5 text-xs font-semibold text-warm-ink hover:opacity-90 whitespace-nowrap shrink-0"
                  >
                    Chúc qua Hub
                  </button>
                )}
              </li>
            );
          })}

          {dayItems.map((item) => {
            const status = getHubScheduleStatus(item, selectedDateIso, todayIso, nowHHMM, timezone);
            const isNext = status === "upcoming" && item.id === firstUpcomingId;
            const voiceTitle = item.voice_message_id ? voiceTitleById.get(item.voice_message_id) : null;
            const cadenceText = item.scheduled_date
              ? `Ngày ${formatShortDate(item.scheduled_date)}`
              : formatDaysMaskVi(item.days_mask);
            return (
              <li key={item.id} className="py-3 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  className="w-full flex items-start justify-between gap-3 text-left hover:opacity-80 transition-opacity"
                >
                  <div className="min-w-0 flex-1 flex items-start gap-2.5">
                    {status === "done" ? (
                      <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 text-safe-ink shrink-0" />
                    ) : status === "missed" ? (
                      <CircleDashed aria-hidden="true" className="mt-0.5 h-4 w-4 text-ink-muted shrink-0" />
                    ) : (
                      <Clock aria-hidden="true" className={clsx("mt-0.5 h-4 w-4 shrink-0", isNext ? "text-warm-ink" : "text-ink-muted")} />
                    )}

                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-ink leading-snug break-words">{item.title}</p>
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
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pt-0.5 whitespace-nowrap">
                    {status === "done" ? (
                      <span className="rounded-full bg-safe-soft px-2 py-0.5 text-[11px] font-semibold text-safe-ink">
                        Đã phát
                      </span>
                    ) : isNext ? (
                      <span className="rounded-full bg-warm-soft px-2 py-0.5 text-[11px] font-semibold text-warm-ink">
                        Sắp tới
                      </span>
                    ) : status === "missed" ? (
                      <span className="text-[11px] font-medium text-ink-muted">Chưa phát</span>
                    ) : null}
                    <span
                      className={clsx(
                        "text-xs sm:text-[13px] tabular-nums",
                        status === "missed" ? "text-ink-muted" : "font-semibold text-accent-ink"
                      )}
                    >
                      {item.time_of_day}
                    </span>
                  </div>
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
