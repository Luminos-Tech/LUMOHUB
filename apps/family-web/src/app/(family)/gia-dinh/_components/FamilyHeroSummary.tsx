"use client";

import React from "react";
import { BellRing, MoonStar, QrCode, Users } from "lucide-react";
import type { HouseholdRead } from "@lumohub/family-shared";
import { TouchButton } from "@/components/ui/TouchButton";

interface FamilyHeroSummaryProps {
  household: HouseholdRead | undefined;
  householdName: string;
  eldersCount: number;
  onOpenInvite: () => void;
}

export function FamilyHeroSummary({
  household,
  householdName,
  eldersCount,
  onOpenInvite,
}: FamilyHeroSummaryProps) {
  const quietLabel = household
    ? household.quiet_hours_enabled
      ? `${household.quiet_start_time} – ${household.quiet_end_time}`
      : "Đang tắt"
    : "21:30 – 06:00";
  const silenceHours = household?.silence_threshold_hours ?? 12;

  return (
    <section className="lumo-card lumo-hero-ambient p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2.5 min-w-0 flex-1">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug text-balance">
            Gia đình &amp; Quy tắc nhà · {householdName}
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
            Quản lý hồ sơ ba mẹ, danh bạ hỗ trợ khẩn cấp, giờ yên tĩnh trên LUMO Hub và nhật ký an toàn của cả nhà.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-3 py-1 text-ink tabular-nums">
            <Users aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
            <span>Ba Mẹ: {eldersCount} hồ sơ</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-3 py-1 text-ink tabular-nums">
            <MoonStar aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
            <span>Giờ yên tĩnh: {quietLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-3 py-1 text-ink tabular-nums">
            <BellRing aria-hidden="true" className="h-3.5 w-3.5 text-warn-ink" />
            <span>Im lặng: Sau {silenceHours} giờ</span>
          </span>
        </div>
      </div>

      <TouchButton size="md" className="w-full sm:w-auto shrink-0 whitespace-nowrap" onClick={onOpenInvite}>
        <QrCode aria-hidden="true" className="h-4 w-4" />
        <span>Mời người thân</span>
      </TouchButton>
    </section>
  );
}
