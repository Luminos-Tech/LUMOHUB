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
  const timeText = h > 0 ? (m > 0 ? `${h} giờ ${m} phút` : `${h} giờ`) : `${m} phút`;
  return isTomorrow ? `Ngày mai · Còn ${timeText}` : diffMin === 0 ? "Sắp phát ngay bây giờ" : `Còn ${timeText}`;
}

export function NextScheduleHero({
  nextSchedule,
  enabledCount,
  totalCount,
  voiceTitle,
  onAdd,
}: NextScheduleHeroProps) {
  return (
    <section className="lumo-card lumo-hero-ambient p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            tone={nextSchedule ? "accent" : "offline"}
            label={nextSchedule ? "Lịch nhắc tiếp theo" : "Chưa bật lịch nào"}
          />
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-elevated px-2.5 py-0.5 text-[11px] font-semibold text-ink-secondary tabular-nums">
            <CalendarClock aria-hidden="true" className="h-3 w-3 text-accent-ink" />
            <span>Đang bật {enabledCount}/{totalCount} lịch</span>
          </span>
        </div>

        {nextSchedule ? (
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-3xl sm:text-[34px] font-bold text-accent-ink tabular-nums leading-none">
              {nextSchedule.time_of_day}
            </span>
            <div className="min-w-0 space-y-1">
              <h1 className="text-lg sm:text-xl font-bold text-ink leading-snug">
                {nextSchedule.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                <span className="inline-flex items-center gap-1 font-semibold text-ink tabular-nums">
                  <Clock aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
                  <span>{countdownLabelVi(nextSchedule.time_of_day)}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatDaysMaskVi(nextSchedule.days_mask)}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  {nextSchedule.voice_message_id ? (
                    <Mic aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink" />
                  ) : (
                    <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
                  )}
                  <span>{voiceTitle ? `Giọng gia đình (${voiceTitle})` : "Giọng đọc LUMO"}</span>
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-ink">Lịch nhắc chăm sóc hằng ngày</h1>
            <p className="text-xs sm:text-sm text-ink-secondary">
              Đặt giờ để LUMO Hub chủ động chào buổi sáng, nhắc uống thuốc hoặc mời ba mẹ điểm danh.
            </p>
          </div>
        )}
      </div>

      <TouchButton size="md" className="w-full sm:w-auto shrink-0 whitespace-nowrap" onClick={onAdd}>
        <Plus aria-hidden="true" className="h-4 w-4" />
        <span>Thêm lịch mới</span>
      </TouchButton>
    </section>
  );
}
