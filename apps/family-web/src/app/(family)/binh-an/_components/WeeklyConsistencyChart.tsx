"use client";

import React, { useState } from "react";
import { CalendarDays, Check, X } from "lucide-react";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import type { WeekDot } from "@lumohub/family-shared";
import { formatShortDate, getShortWeekdayVi } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface WeeklyConsistencyChartProps {
  weekDots: WeekDot[];
  timezone: string;
  modalOpen?: boolean;
  onModalOpenChange?: (open: boolean) => void;
}

export function WeeklyConsistencyChart({
  weekDots,
  timezone,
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
      <div className="pt-3 border-t border-border space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs sm:text-sm font-semibold text-ink-secondary truncate">
              Nhịp điểm danh 7 ngày
            </span>
            <span className="rounded-full bg-safe-soft px-2 py-0.5 text-[11px] font-bold text-safe-ink tabular-nums shrink-0">
              {checkedCount}/{weekDots.length} ngày
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="min-h-[36px] shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-btn px-2 text-xs sm:text-sm font-semibold text-accent-ink hover:bg-bg-muted"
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
                  "lumo-pressable min-h-[54px] rounded-subcard border py-1.5 px-1 flex flex-col items-center justify-between gap-1.5 bg-surface-elevated hover:border-border-strong",
                  isToday ? "border-accent/45" : "border-border"
                )}
              >
                <span
                  className={clsx(
                    "text-[11px] leading-none",
                    isToday ? "font-bold text-accent-ink" : "font-semibold text-ink-muted"
                  )}
                >
                  {getShortWeekdayVi(dot.date)}
                </span>
                <div className="w-4 h-5 rounded-full bg-bg-muted/80 p-0.5 flex items-end justify-center overflow-hidden">
                  <span
                    aria-hidden="true"
                    className={clsx(
                      "w-full rounded-full transition-all duration-300 flex items-center justify-center",
                      dot.checked_in ? "h-full bg-safe" : "h-1.5 bg-border-strong"
                    )}
                  >
                    {dot.checked_in ? (
                      <Check aria-hidden="true" className="h-2.5 w-2.5 text-on-accent stroke-[3]" />
                    ) : null}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {showModal ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="week-modal-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-40 lumo-backdrop p-4 flex items-center justify-center"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowModal(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.985 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="lumo-card w-full max-w-md p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="week-modal-title" className="text-base sm:text-lg font-bold text-ink">
                  Chi tiết điểm danh 7 ngày
                </h2>
                <button
                  type="button"
                  aria-label="Đóng cửa sổ chi tiết"
                  onClick={() => setShowModal(false)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-btn text-ink-secondary hover:bg-bg-muted"
                >
                  <X aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>
              <ul className="divide-y divide-border">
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
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
