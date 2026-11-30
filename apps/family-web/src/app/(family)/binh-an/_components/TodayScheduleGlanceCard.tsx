"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import type { ScheduleRead } from "@lumohub/family-shared";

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
    <section className="lumo-card p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock aria-hidden="true" className="h-4 w-4 text-accent" />
          <h2 className="text-base font-bold text-ink">
            Lịch nhắc hôm nay ({enabledCount})
          </h2>
        </div>
        <Link
          href="/lich-nhac"
          className="min-h-[44px] inline-flex items-center gap-1 rounded-btn px-2 text-sm font-semibold text-accent hover:bg-bg-muted"
        >
          <span>Quản lý</span>
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>

      {upcoming.length === 0 ? (
        <div className="lumo-subcard p-3.5 flex items-center justify-between gap-3">
          <p className="text-sm text-ink-secondary">
            Chưa có lịch nhắc đang bật hôm nay.
          </p>
          <Link
            href="/lich-nhac"
            className="min-h-[44px] inline-flex items-center rounded-btn bg-accent-soft px-3 text-sm font-semibold text-accent shrink-0"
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
                className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex items-center gap-3">
                  <span
                    className={
                      isNext
                        ? "rounded-btn bg-accent-soft px-2.5 py-1 text-sm font-bold text-accent tabular-nums shrink-0"
                        : "rounded-btn bg-bg-muted px-2.5 py-1 text-sm font-semibold text-ink-secondary tabular-nums shrink-0"
                    }
                  >
                    {item.time_of_day}
                  </span>
                  <span className="text-sm font-semibold text-ink truncate">
                    {item.title}
                  </span>
                </div>
                {isNext ? (
                  <span className="text-xs font-bold text-accent shrink-0">Sắp tới</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
