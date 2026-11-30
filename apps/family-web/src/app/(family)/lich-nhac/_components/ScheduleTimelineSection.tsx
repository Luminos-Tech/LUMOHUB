"use client";

import React from "react";
import { CalendarClock, ChevronRight, HandHeart, Mic, Moon, Pill, Sun, Volume2 } from "lucide-react";
import clsx from "clsx";
import type { ScheduleRead, ScheduleType } from "@lumohub/family-shared";
import { formatDaysMaskVi } from "@/lib/format";

interface ScheduleTimelineSectionProps {
  title: string;
  items: ScheduleRead[];
  voiceTitleById: Map<number, string>;
  busyId: number | null;
  onEdit: (item: ScheduleRead) => void;
  onToggle: (item: ScheduleRead) => void;
}

function getTypeStyle(type: ScheduleType): { icon: React.ReactNode; dotClass: string } {
  switch (type) {
    case "morning_greeting":
      return {
        icon: <Sun aria-hidden="true" className="h-3.5 w-3.5 text-warn-ink" />,
        dotClass: "border-warn bg-warn-soft",
      };
    case "medicine":
      return {
        icon: <Pill aria-hidden="true" className="h-3.5 w-3.5 text-danger-ink" />,
        dotClass: "border-danger bg-danger-soft",
      };
    case "checkin_prompt":
      return {
        icon: <HandHeart aria-hidden="true" className="h-3.5 w-3.5 text-safe-ink" />,
        dotClass: "border-safe bg-safe-soft",
      };
    case "evening_care":
      return {
        icon: <Moon aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />,
        dotClass: "border-accent bg-accent-soft",
      };
    default:
      return {
        icon: <CalendarClock aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />,
        dotClass: "border-accent bg-accent-soft",
      };
  }
}

export function ScheduleTimelineSection({
  title,
  items,
  voiceTitleById,
  busyId,
  onEdit,
  onToggle,
}: ScheduleTimelineSectionProps) {
  return (
    <section className="lumo-card p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">{title}</h2>
        <span className="text-[11px] font-semibold text-ink-muted tabular-nums">{items.length} mục</span>
      </div>

      <div className="lumo-timeline-rail space-y-2.5">
        {items.map((item) => {
          const style = getTypeStyle(item.schedule_type);
          const voiceLabel = item.voice_message_id
            ? `Giọng gia đình: ${voiceTitleById.get(item.voice_message_id) ?? "Đã chọn"}`
            : item.tts_text || "Giọng đọc LUMO";

          return (
            <div key={item.id} className="relative flex items-center gap-3">
              <span
                aria-hidden="true"
                className={clsx(
                  "relative z-10 h-6 w-6 rounded-full border flex items-center justify-center shrink-0 transition-opacity",
                  style.dotClass,
                  !item.is_enabled && "opacity-50"
                )}
              >
                {style.icon}
              </span>

              <div className="lumo-subcard flex-1 min-w-0 px-3 py-2.5 flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => onEdit(item)}
                  className={clsx(
                    "min-h-[44px] flex-1 min-w-0 flex items-center gap-3 text-left rounded-btn hover:bg-bg-muted/60 px-1.5 -mx-1.5 py-0.5 transition-opacity",
                    !item.is_enabled && "opacity-55"
                  )}
                >
                  <span className="min-w-[58px] text-base sm:text-lg font-bold text-accent-ink tabular-nums shrink-0">
                    {item.time_of_day}
                  </span>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm sm:text-[15px] font-semibold text-ink truncate">{item.title}</p>
                    <p className="text-xs text-ink-secondary flex items-center gap-1.5 truncate">
                      <span>{formatDaysMaskVi(item.days_mask)}</span>
                      <span aria-hidden="true">·</span>
                      {item.voice_message_id ? (
                        <Mic aria-hidden="true" className="h-3 w-3 text-safe-ink shrink-0" />
                      ) : (
                        <Volume2 aria-hidden="true" className="h-3 w-3 text-accent-ink shrink-0" />
                      )}
                      <span className="truncate">{voiceLabel}</span>
                    </p>
                  </div>

                  <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0" />
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={item.is_enabled}
                  aria-label={`Bật tắt ${item.title}`}
                  disabled={busyId === item.id}
                  onClick={() => onToggle(item)}
                  className={clsx(
                    "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200",
                    item.is_enabled
                      ? "border-accent bg-accent"
                      : "border-border-strong bg-offline-soft"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={clsx(
                      "inline-block h-5 w-5 rounded-full bg-on-accent shadow-sm transition-transform duration-200",
                      item.is_enabled ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
