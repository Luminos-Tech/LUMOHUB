"use client";

import React from "react";
import clsx from "clsx";
import type { ScheduleRead, ScheduleType } from "@lumohub/family-shared";
import { formatDaysMaskVi } from "@/lib/format";

interface ScheduleTimelineSectionProps {
  items: ScheduleRead[];
  voiceTitleById: Map<number, string>;
  busyId: number | null;
  onEdit: (item: ScheduleRead) => void;
  onToggle: (item: ScheduleRead) => void;
}

const ACCENT_BAR_CLASS: Record<ScheduleType, string> = {
  morning_greeting: "bg-warm",
  medicine: "bg-danger",
  checkin_prompt: "bg-safe",
  evening_care: "bg-plum",
  custom: "bg-accent",
};

export function ScheduleTimelineSection({
  items,
  voiceTitleById,
  busyId,
  onEdit,
  onToggle,
}: ScheduleTimelineSectionProps) {
  return (
    <section className="lumo-group divide-y divide-border overflow-hidden">
      {items.map((item) => {
        const barCls = ACCENT_BAR_CLASS[item.schedule_type] ?? ACCENT_BAR_CLASS.custom;
        const sourceLabel = item.voice_message_id
          ? (voiceTitleById.get(item.voice_message_id) ?? "Bản thu")
          : item.tts_text || "Giọng LUMO";

        return (
          <div key={item.id} className="px-3.5 sm:px-4 py-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => onEdit(item)}
              className={clsx(
                "flex-1 min-w-0 min-h-[40px] flex items-center gap-3 text-left rounded-btn hover:bg-bg-muted/50 px-1.5 -mx-1.5 py-0.5 transition-opacity",
                !item.is_enabled && "opacity-55"
              )}
            >
              <span
                className={clsx(
                  "w-12 text-sm sm:text-[15px] font-bold tabular-nums shrink-0",
                  item.is_enabled ? "text-ink" : "text-ink-muted"
                )}
              >
                {item.time_of_day}
              </span>

              <span
                aria-hidden="true"
                className={clsx("w-[3px] self-stretch min-h-[34px] rounded-full shrink-0", barCls)}
              />

              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-semibold text-ink truncate leading-snug">{item.title}</p>
                <p className="text-xs text-ink-muted truncate">
                  {formatDaysMaskVi(item.days_mask)} · {sourceLabel}
                </p>
              </div>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={item.is_enabled}
              aria-label={`Bật tắt ${item.title}`}
              disabled={busyId === item.id}
              onClick={() => onToggle(item)}
              className={clsx(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200",
                item.is_enabled ? "bg-accent" : "bg-bg-muted"
              )}
            >
              <span
                aria-hidden="true"
                className={clsx(
                  "inline-block h-4 w-4 rounded-full bg-on-accent shadow-sm transition-transform duration-200",
                  item.is_enabled ? "translate-x-6" : "translate-x-1"
                )}
              />
            </button>
          </div>
        );
      })}
    </section>
  );
}
