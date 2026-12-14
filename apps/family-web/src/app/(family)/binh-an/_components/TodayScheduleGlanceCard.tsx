"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import clsx from "clsx";
import { CalendarClock, ChevronRight } from "lucide-react";
import type { ScheduleRead } from "@lumohub/family-shared";
import { IconActionButton } from "@/components/ui/SettingsList";

interface TodayScheduleGlanceCardProps {
  schedules: ScheduleRead[];
}

export function TodayScheduleGlanceCard({ schedules }: TodayScheduleGlanceCardProps) {
  const { enabledCount, upcoming, nextId } = useMemo(() => {
    const active = [...schedules]
      .filter((s) => s.is_enabled)
      .sort((a, b) => a.time_of_day.localeCompare(b.time_of_day));
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const firstUpcoming = active.find((s) => s.time_of_day >= nowHHMM) ?? active[0] ?? null;
    return {
      enabledCount: active.length,
      upcoming: active.slice(0, 3),
      nextId: firstUpcoming?.id ?? null,
    };
  }, [schedules]);

  return (
    <section className="lumo-group p-4 sm:p-5 space-y-3 h-full">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock aria-hidden="true" className="h-4 w-4 text-plum-ink shrink-0" />
          <h2 className="text-[15px] sm:text-base font-bold text-ink whitespace-nowrap">Lịch nhắc</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">{enabledCount}</span>
        </div>
        <IconActionButton href="/lich-nhac" label="Quản lý lịch nhắc">
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </IconActionButton>
      </div>

      {upcoming.length === 0 ? (
        <div className="pt-1 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-ink-secondary">
            Chưa có lịch nhắc đang bật hôm nay.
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
          {upcoming.map((item) => {
            const isNext = item.id === nextId;
            return (
              <li
                key={item.id}
                className="py-2 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span
                    className={clsx(
                      "min-w-[44px] text-sm tabular-nums shrink-0",
                      isNext ? "font-bold text-accent-ink" : "font-semibold text-ink-secondary"
                    )}
                  >
                    {item.time_of_day}
                  </span>
                  <span className="text-sm font-semibold text-ink truncate">
                    {item.title}
                  </span>
                </div>
                {isNext ? (
                  <span className="text-[11px] font-semibold text-warm-ink shrink-0 whitespace-nowrap">
                    Sắp tới
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

