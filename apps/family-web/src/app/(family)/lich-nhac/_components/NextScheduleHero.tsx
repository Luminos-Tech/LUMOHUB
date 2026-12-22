"use client";

import React from "react";
import clsx from "clsx";
import { CalendarClock, Clock, Mic, Plus, Volume2 } from "lucide-react";
import type { ScheduleRead } from "@lumohub/family-shared";
import { formatDaysMaskVi, formatShortDate } from "@lumohub/family-shared";
import { useHubHeroTone } from "@/lib/use-hub-hero-tone";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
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
  const { heroClass } = useHubHeroTone();

  return (
    <section className={clsx("relative overflow-hidden p-4 sm:p-5 lumo-hero-dark", heroClass)}>
      <HeroWaveBg />
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={nextSchedule ? "safe" : "offline"}
              label={nextSchedule ? "Lịch tiếp theo" : "Chưa bật lịch"}
            />
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-hero-subtext tabular-nums">
              <CalendarClock aria-hidden="true" className="h-3.5 w-3.5 text-hero-accent" />
              <span>Bật {enabledCount}/{totalCount}</span>
            </span>
          </div>

          {nextSchedule ? (
            <div className="flex items-start gap-3">
              <span className="text-2xl sm:text-3xl font-bold text-hero-text tabular-nums leading-none pt-0.5 shrink-0">
                {nextSchedule.time_of_day}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <h1 className="text-base sm:text-lg font-bold text-hero-text leading-snug text-balance">
                  {nextSchedule.title}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-hero-subtext">
                  <span className="inline-flex items-center gap-1 rounded-full bg-warm-pop px-2 py-0.5 text-[11px] font-bold text-warm-pop-ink tabular-nums whitespace-nowrap">
                    <Clock aria-hidden="true" className="h-3 w-3 shrink-0" />
                    <span>{countdownLabelVi(nextSchedule.time_of_day)}</span>
                  </span>
                  <span className="whitespace-nowrap">
                    {nextSchedule.scheduled_date
                      ? `Ngày ${formatShortDate(nextSchedule.scheduled_date)}`
                      : formatDaysMaskVi(nextSchedule.days_mask)}
                  </span>
                  <span className="inline-flex items-center gap-1 min-w-0">
                    {nextSchedule.voice_message_id ? (
                      <Mic aria-hidden="true" className="h-3.5 w-3.5 text-hero-safe shrink-0" />
                    ) : (
                      <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-hero-accent shrink-0" />
                    )}
                    <span className="truncate">{voiceTitle ?? "Giọng LUMO"}</span>
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-0.5">
              <h1 className="text-lg sm:text-xl font-bold text-hero-text">Lịch nhắc hằng ngày</h1>
              <p className="text-xs sm:text-sm text-hero-subtext">
                Đặt giờ để LUMO Hub tự phát nhắc ba mẹ.
              </p>
            </div>
          )}
        </div>

        <TouchButton variant="warm" size="sm" className="shrink-0 whitespace-nowrap" onClick={onAdd}>
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>Thêm</span>
        </TouchButton>
      </div>
    </section>
  );
}
