"use client";

import React from "react";
import { CalendarClock, Clock, Mic, Plus, Volume2 } from "lucide-react";
import type { ScheduleRead } from "@lumohub/family-shared";
import { formatDaysMaskVi } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface NextScheduleHeroProps {
  nextSchedule: ScheduleRead | null;
  enabledCount: number;
  totalCount: number;
  voiceTitle: string | null;
  onAdd: () => void;
}

function countdownLabelVi(hhmm: string): string {
  const [hhStr, mmStr] = hhmm.split(":");
  const targetH = Number(hhStr);
  const targetM = Number(mmStr);
  if (!Number.isFinite(targetH) || !Number.isFinite(targetM)) return "Hôm nay";

  const now = new Date();
  const nowTotal = now.getHours() * 60 + now.getMinutes();
  const targetTotal = targetH * 60 + targetM;
  const diffMin = targetTotal >= nowTotal ? targetTotal - nowTotal : 24 * 60 - nowTotal + targetTotal;
  const isTomorrow = targetTotal < nowTotal;

  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  const timeText = h > 0 ? (m > 0 ? `${h}g ${m}p` : `${h}g`) : `${m}p`;
  return isTomorrow ? `Ngày mai · ${timeText}` : diffMin === 0 ? "Sắp phát" : `Còn ${timeText}`;
}

export function NextScheduleHero({
  nextSchedule,
  enabledCount,
  totalCount,
  voiceTitle,
  onAdd,
}: NextScheduleHeroProps) {
  return (
    <section className="py-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            tone={nextSchedule ? "safe" : "offline"}
            label={nextSchedule ? "Lịch tiếp theo" : "Chưa bật lịch"}
          />
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary tabular-nums">
            <CalendarClock aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
            <span>Bật {enabledCount}/{totalCount}</span>
          </span>
        </div>

        {nextSchedule ? (
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-3xl sm:text-[34px] font-bold text-ink tabular-nums leading-none">
              {nextSchedule.time_of_day}
            </span>
            <div className="min-w-0 space-y-1">
              <h1 className="text-lg sm:text-xl font-bold text-ink leading-snug">
                {nextSchedule.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-secondary">
                <span className="inline-flex items-center gap-1 rounded-full bg-warm-pop px-2 py-0.5 text-[11px] font-bold text-warm-pop-ink tabular-nums">
                  <Clock aria-hidden="true" className="h-3 w-3" />
                  <span>{countdownLabelVi(nextSchedule.time_of_day)}</span>
                </span>
                <span>{formatDaysMaskVi(nextSchedule.days_mask)}</span>
                <span className="inline-flex items-center gap-1">
                  {nextSchedule.voice_message_id ? (
                    <Mic aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink" />
                  ) : (
                    <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
                  )}
                  <span>{voiceTitle ?? "Giọng LUMO"}</span>
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-ink">Lịch nhắc hằng ngày</h1>
            <p className="text-xs sm:text-sm text-ink-secondary">
              Đặt giờ để LUMO Hub tự phát nhắc ba mẹ.
            </p>
          </div>
        )}
      </div>

      <TouchButton variant="warm" size="md" className="w-full sm:w-auto shrink-0 whitespace-nowrap" onClick={onAdd}>
        <Plus aria-hidden="true" className="h-4 w-4" />
        <span>Thêm lịch</span>
      </TouchButton>
    </section>
  );
}
