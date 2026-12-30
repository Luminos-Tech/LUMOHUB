"use client";

import React, { useMemo } from "react";
import clsx from "clsx";
import { Cake, CalendarClock, CheckCircle2, ChevronRight, CircleDashed, Clock } from "lucide-react";
import {
  formatLocalDateIso,
  formatLocalTimeHHMM,
  getHubScheduleStatus,
  getTurningAge,
  isBirthdayOnDate,
  scheduleAppliesOnDate,
  type ElderRead,
  type ScheduleRead,
} from "@lumohub/family-shared";
import { useNowTick } from "@/hooks/useNowTick";
import { FamilyLink } from "@/components/layout/FamilyLink";
import { IconActionButton } from "@/components/ui/SettingsList";

interface TodayScheduleGlanceCardProps {
  schedules: ScheduleRead[];
  elders?: ElderRead[];
  timezone: string;
}

export function TodayScheduleGlanceCard({
  schedules,
  elders = [],
  timezone,
}: TodayScheduleGlanceCardProps) {
  const nowMs = useNowTick();

  const { todayIso, items, doneCount, nextId, birthdays } = useMemo(() => {
    const dateIso = formatLocalDateIso(nowMs, timezone);
    const nowHHMM = formatLocalTimeHHMM(nowMs, timezone);
    const todayList = schedules
      .filter((s) => scheduleAppliesOnDate(s, dateIso))
      .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));

    let done = 0;
    let firstUpcomingId: number | null = null;
    for (const item of todayList) {
      const status = getHubScheduleStatus(item, dateIso, dateIso, nowHHMM, timezone);
      if (status === "done") done += 1;
      else if (status === "upcoming" && firstUpcomingId === null) firstUpcomingId = item.id;
    }

    const bdays = elders.filter((el) => isBirthdayOnDate(el.birth_date, dateIso));
    return { todayIso: dateIso, items: todayList, doneCount: done, nextId: firstUpcomingId, birthdays: bdays };
  }, [schedules, elders, timezone, nowMs]);

  const nowHHMM = formatLocalTimeHHMM(nowMs, timezone);

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock aria-hidden="true" className="h-4 w-4 text-plum-ink shrink-0" />
          <h2 className="text-[15px] sm:text-base font-bold text-ink whitespace-nowrap">Lịch nhắc hôm nay</h2>
          {items.length > 0 ? (
            <span className="text-xs font-semibold text-ink-muted tabular-nums whitespace-nowrap">
              {doneCount}/{items.length} đã phát
            </span>
          ) : null}
        </div>
        <IconActionButton href="/lich-nhac" label="Quản lý lịch nhắc">
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </IconActionButton>
      </div>

      {items.length === 0 && birthdays.length === 0 ? (
        <div className="pt-1 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-ink-secondary">Chưa có lịch nhắc hôm nay.</p>
          <FamilyLink
            href="/lich-nhac"
            className="min-h-[36px] inline-flex items-center rounded-btn bg-accent-soft px-3 text-xs sm:text-sm font-semibold text-accent-ink shrink-0 whitespace-nowrap"
          >
            Thêm lịch
          </FamilyLink>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {birthdays.map((el) => {
            const age = getTurningAge(el.birth_date, todayIso);
            return (
              <li key={`bday-${el.id}`} className="py-2.5 first:pt-0.5 last:pb-0.5">
                <FamilyLink href="/lich-nhac" className="flex items-center justify-between gap-3 hover:opacity-85 transition-opacity">
                  <div className="min-w-0 flex items-center gap-2.5">
                    <Cake aria-hidden="true" className="h-4 w-4 text-warm-ink shrink-0" />
                    <span className="text-sm font-semibold text-ink truncate">
                      Sinh nhật {el.display_name}{age ? ` (${age} tuổi)` : ""}
                    </span>
                  </div>
                  <span className="rounded-full bg-warm-soft px-2 py-0.5 text-[11px] font-semibold text-warm-ink whitespace-nowrap shrink-0">
                    Hôm nay
                  </span>
                </FamilyLink>
              </li>
            );
          })}

          {items.map((item) => {
            const status = getHubScheduleStatus(item, todayIso, todayIso, nowHHMM, timezone);
            const isNext = status === "upcoming" && item.id === nextId;
            return (
              <li key={item.id} className="py-2.5 first:pt-0.5 last:pb-0.5">
                <FamilyLink
                  href="/lich-nhac"
                  className="flex items-start justify-between gap-3 hover:opacity-85 transition-opacity"
                >
                  <div className="min-w-0 flex-1 flex items-start gap-2.5">
                    {status === "done" ? (
                      <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 text-safe-ink shrink-0" />
                    ) : status === "upcoming" ? (
                      <Clock aria-hidden="true" className={clsx("mt-0.5 h-4 w-4 shrink-0", isNext ? "text-warm-ink" : "text-ink-muted")} />
                    ) : (
                      <CircleDashed aria-hidden="true" className="mt-0.5 h-4 w-4 text-ink-muted shrink-0" />
                    )}
                    <span className="text-sm font-medium text-ink leading-snug break-words">{item.title}</span>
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
                        status === "missed"
                          ? "text-ink-muted"
                          : isNext
                            ? "font-bold text-accent-ink"
                            : "font-semibold text-ink-secondary"
                      )}
                    >
                      {item.time_of_day}
                    </span>
                  </div>
                </FamilyLink>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
