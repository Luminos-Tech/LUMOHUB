"use client";

import React from "react";
import Link from "next/link";
import { CalendarClock, Mic, Users, Watch } from "lucide-react";

interface QuickShortcutsStripProps {
  voicesCount: number;
  enabledSchedules: number;
  bandsCount: number;
  eldersCount: number;
  onOpenBandSheet: () => void;
}

export function QuickShortcutsStrip({
  voicesCount,
  enabledSchedules,
  bandsCount,
  eldersCount,
  onOpenBandSheet,
}: QuickShortcutsStripProps) {
  return (
    <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
      <Link
        href="/loi-nhan"
        className="lumo-card lumo-pressable lumo-card-interactive p-2.5 sm:p-3 flex flex-col items-center text-center gap-1.5 min-w-0"
      >
        <span className="h-10 w-10 rounded-full bg-warm-soft text-warm-ink flex items-center justify-center shrink-0">
          <Mic aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="text-xs font-bold text-ink truncate w-full">Lời nhắn</span>
        <span className="text-[11px] font-semibold text-ink-muted tabular-nums leading-none">
          {voicesCount}/4
        </span>
      </Link>

      <Link
        href="/lich-nhac"
        className="lumo-card lumo-pressable lumo-card-interactive p-2.5 sm:p-3 flex flex-col items-center text-center gap-1.5 min-w-0"
      >
        <span className="h-10 w-10 rounded-full bg-plum-soft text-plum-ink flex items-center justify-center shrink-0">
          <CalendarClock aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="text-xs font-bold text-ink truncate w-full">Lịch nhắc</span>
        <span className="text-[11px] font-semibold text-ink-muted tabular-nums leading-none">
          {enabledSchedules} bật
        </span>
      </Link>

      <button
        type="button"
        onClick={onOpenBandSheet}
        className="lumo-card lumo-pressable lumo-card-interactive p-2.5 sm:p-3 flex flex-col items-center text-center gap-1.5 min-w-0"
      >
        <span className="h-10 w-10 rounded-full bg-accent-soft text-accent-ink flex items-center justify-center shrink-0">
          <Watch aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="text-xs font-bold text-ink truncate w-full">Band</span>
        <span className="text-[11px] font-semibold text-ink-muted tabular-nums leading-none">
          {bandsCount}/2
        </span>
      </button>

      <Link
        href="/gia-dinh"
        className="lumo-card lumo-pressable lumo-card-interactive p-2.5 sm:p-3 flex flex-col items-center text-center gap-1.5 min-w-0"
      >
        <span className="h-10 w-10 rounded-full bg-safe-soft text-safe-ink flex items-center justify-center shrink-0">
          <Users aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="text-xs font-bold text-ink truncate w-full">Gia đình</span>
        <span className="text-[11px] font-semibold text-ink-muted tabular-nums leading-none">
          {eldersCount} hồ sơ
        </span>
      </Link>
    </div>
  );
}
