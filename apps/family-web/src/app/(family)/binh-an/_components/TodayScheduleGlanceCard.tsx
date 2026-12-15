"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { CalendarClock, Check, ChevronRight } from "lucide-react";
import {
  formatLocalDateIso,
  scheduleAppliesOnDate,
  type ScheduleRead,
} from "@lumohub/family-shared";
import { IconActionButton } from "@/components/ui/SettingsList";

interface TodayScheduleGlanceCardProps {
  schedules: ScheduleRead[];
  timezone: string;
  onToggleComplete: (item: ScheduleRead, targetCompletedDate: string | null) => Promise<void>;
}

export function TodayScheduleGlanceCard({
  schedules,
  timezone,
  onToggleComplete,
}: TodayScheduleGlanceCardProps) {
  const [busyId, setBusyId] = useState<number | null>(null);

  const { todayIso, items, doneCount, nextId } = useMemo(() => {
    const now = new Date();
    const dateIso = formatLocalDateIso(now, timezone);
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const hh = parts.find((p) => p.type === "hour")?.value ?? "00";
    const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
    const nowHHMM = `${hh}:${mm}`;

    const todayList = schedules
      .filter((s) => scheduleAppliesOnDate(s, dateIso))
      .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
    const pending = todayList.filter((s) => s.completed_date !== dateIso);
    const nextItem = pending.find((s) => s.time_of_day >= nowHHMM) ?? pending[0] ?? null;

    return {
      todayIso: dateIso,
      items: todayList,
      doneCount: todayList.length - pending.length,
      nextId: nextItem?.id ?? null,
    };
  }, [schedules, timezone]);

  const handleCheck = async (item: ScheduleRead, isDone: boolean) => {
    if (busyId !== null) return;
    setBusyId(item.id);
    try {
      await onToggleComplete(item, isDone ? null : todayIso);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock aria-hidden="true" className="h-4 w-4 text-plum-ink shrink-0" />
          <h2 className="text-[15px] sm:text-base font-bold text-ink whitespace-nowrap">
            Lịch nhắc hôm nay
          </h2>
          {items.length > 0 ? (
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              {doneCount}/{items.length}
            </span>
          ) : null}
        </div>
        <IconActionButton href="/lich-nhac" label="Quản lý lịch nhắc">
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </IconActionButton>
      </div>

      {items.length === 0 ? (
        <div className="pt-1 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-ink-secondary">
            Chưa có lịch nhắc hôm nay.
          </p>
          <Link
            href="/lich-nhac"
            className="min-h-[36px] inline-flex items-center rounded-btn bg-accent-soft px-3 text-xs sm:text-sm font-semibold text-accent-ink shrink-0 whitespace-nowrap"
          >
            Thêm lịch
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => {
            const isDone = item.completed_date === todayIso;
            const isNext = !isDone && item.id === nextId;
            return (
              <li
                key={item.id}
                className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-start justify-between gap-3"
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  aria-label={`Đánh dấu "${item.title}" ${isDone ? "chưa xong" : "đã hoàn thành"}`}
                  disabled={busyId === item.id}
                  onClick={() => void handleCheck(item, isDone)}
                  className="min-w-0 flex-1 flex items-start gap-2.5 text-left disabled:opacity-60"
                >
                  <span
                    className={clsx(
                      "mt-0.5 h-5 w-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors",
                      isDone
                        ? "bg-safe border-safe text-on-accent"
                        : "border-border-strong bg-surface hover:border-accent"
                    )}
                  >
                    {isDone ? <Check aria-hidden="true" className="h-3.5 w-3.5 stroke-[2.5]" /> : null}
                  </span>
                  <span
                    className={clsx(
                      "text-sm leading-snug break-words",
                      isDone ? "line-through text-ink-muted" : "font-medium text-ink"
                    )}
                  >
                    {item.title}
                  </span>
                </button>

                <div className="flex items-center gap-2 shrink-0 pt-0.5">
                  {isNext ? (
                    <span className="rounded-full bg-warm-soft px-2 py-0.5 text-[11px] font-semibold text-warm-ink whitespace-nowrap">
                      Sắp tới
                    </span>
                  ) : null}
                  <span
                    className={clsx(
                      "text-xs sm:text-[13px] tabular-nums",
                      isDone
                        ? "text-ink-muted"
                        : isNext
                          ? "font-bold text-accent-ink"
                          : "font-semibold text-ink-secondary"
                    )}
                  >
                    {item.time_of_day}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
