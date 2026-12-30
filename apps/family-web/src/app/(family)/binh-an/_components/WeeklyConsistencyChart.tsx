"use client";

import React, { useState } from "react";
import { CalendarDays, Check } from "lucide-react";
import clsx from "clsx";
import type { WeekDot } from "@lumohub/family-shared";
import { formatShortDate, getShortWeekdayVi } from "@lumohub/family-shared";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface WeeklyConsistencyChartProps {
  weekDots: WeekDot[];
  timezone: string;
  onDark?: boolean;
  modalOpen?: boolean;
  onModalOpenChange?: (open: boolean) => void;
}

export function WeeklyConsistencyChart({
  weekDots,
  timezone,
  onDark = false,
  modalOpen,
  onModalOpenChange,
}: WeeklyConsistencyChartProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const showModal = modalOpen !== undefined ? modalOpen : internalOpen;
  const setShowModal = onModalOpenChange ?? setInternalOpen;

  if (weekDots.length === 0) return null;

  const checkedCount = weekDots.filter((d) => d.checked_in).length;

  return (
    <>
      <div className={clsx("pt-3 border-t space-y-2.5", onDark ? "border-hero-track" : "border-border")}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={clsx("text-xs sm:text-sm font-semibold truncate", onDark ? "text-hero-subtext" : "text-ink-secondary")}>
              Nhịp điểm danh 7 ngày
            </span>
            <span
              className={clsx(
                "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums shrink-0",
                onDark ? "bg-hero-tray text-hero-safe" : "bg-safe-soft text-safe-ink"
              )}
            >
              {checkedCount}/{weekDots.length} ngày
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className={clsx(
              "min-h-[36px] shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-btn px-2 text-xs sm:text-sm font-semibold",
              onDark ? "text-hero-accent hover:bg-hero-tray" : "text-accent-ink hover:bg-bg-muted"
            )}
          >
            <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Chi tiết</span>
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {weekDots.map((dot, idx) => {
            const isToday = idx === weekDots.length - 1;
            return (
              <button
                key={dot.date}
                type="button"
                onClick={() => setShowModal(true)}
                aria-label={`${getShortWeekdayVi(dot.date)} ngày ${formatShortDate(dot.date, timezone)}: ${
                  dot.checked_in ? "Đã điểm danh" : "Chưa ghi nhận"
                }`}
                className={clsx(
                  "lumo-pressable min-h-[54px] rounded-subcard py-1.5 px-1 flex flex-col items-center justify-center gap-1.5 transition-colors",
                  isToday
                    ? onDark
                      ? "bg-hero-tray"
                      : "bg-accent-soft"
                    : onDark
                      ? "hover:bg-hero-tray/65"
                      : "hover:bg-bg-muted/70"
                )}
              >
                <span
                  className={clsx(
                    "text-[11px] leading-none",
                    isToday
                      ? onDark
                        ? "font-bold text-hero-text"
                        : "font-bold text-accent-ink"
                      : onDark
                        ? "font-semibold text-hero-subtext"
                        : "font-semibold text-ink-muted"
                  )}
                >
                  {getShortWeekdayVi(dot.date)}
                </span>
                <span
                  aria-hidden="true"
                  className={clsx(
                    "h-6 w-6 rounded-full flex items-center justify-center transition-colors",
                    dot.checked_in
                      ? onDark
                        ? "bg-hero-safe text-warm-pop-ink"
                        : "bg-safe text-on-accent"
                      : onDark
                        ? "bg-hero-track"
                        : "bg-bg-muted"
                  )}
                >
                  {dot.checked_in ? (
                    <Check aria-hidden="true" className="h-3.5 w-3.5 stroke-[3]" />
                  ) : (
                    <span className={clsx("h-2 w-2 rounded-full", onDark ? "bg-hero-subtext/55" : "bg-ink-muted")} />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <SettingsSheet
        open={showModal}
        title="Chi tiết điểm danh 7 ngày"
        onClose={() => setShowModal(false)}
      >
        <ul className="-my-2 lumo-hairline-divide">
          {weekDots.map((dot) => (
            <li key={dot.date} className="py-3 flex items-center justify-between gap-3 text-sm">
              <span className="font-semibold text-ink tabular-nums">
                {getShortWeekdayVi(dot.date)} · {formatShortDate(dot.date, timezone)}
              </span>
              <StatusBadge
                tone={dot.checked_in ? "safe" : "offline"}
                label={dot.checked_in ? "Đã điểm danh" : "Chưa có dữ liệu"}
              />
            </li>
          ))}
        </ul>
      </SettingsSheet>
    </>
  );
}
