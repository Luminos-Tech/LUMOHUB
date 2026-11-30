"use client";

import React from "react";
import { CheckCircle2, Mic, Radio } from "lucide-react";
import clsx from "clsx";
import type { VoiceRead } from "@lumohub/family-shared";
import { formatDurationSec } from "@/lib/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";

interface VoiceStudioHeroProps {
  voices: VoiceRead[];
  hubOnline: boolean;
  hasHub: boolean;
  onQuickRecordNext: () => void;
}

const RADIUS = 32;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function VoiceStudioHero({
  voices,
  hubOnline,
  hasHub,
  onQuickRecordNext,
}: VoiceStudioHeroProps) {
  const count = voices.length;
  const totalMs = voices.reduce((acc, v) => acc + v.duration_ms, 0);
  const syncedCount = voices.filter((v) => Boolean(v.synced_to_hub_at)).length;
  const progressPct = Math.min(100, (count / 4) * 100);
  const dashOffset = CIRCUMFERENCE * (1 - progressPct / 100);

  const progressRing = (
    <div
      role="progressbar"
      aria-label={`Tiến độ 4 lời nhắn gia đình: ${count} trên 4`}
      aria-valuemin={0}
      aria-valuemax={4}
      aria-valuenow={count}
      className="relative h-[74px] w-[74px] sm:h-[78px] sm:w-[78px] flex items-center justify-center"
    >
      <svg viewBox="0 0 78 78" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="39" cy="39" r={RADIUS} fill="none" strokeWidth="7" className="stroke-bg-muted" />
        <circle
          cx="39"
          cy="39"
          r={RADIUS}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          className={clsx(
            "lumo-dial-progress",
            count === 4 ? "stroke-safe-ink" : count > 0 ? "stroke-accent-ink" : "stroke-offline"
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-base font-bold text-ink tabular-nums leading-none">{count}/4</span>
        <span className="text-[10px] font-semibold text-ink-muted mt-0.5 leading-none">bản thu</span>
      </div>
    </div>
  );

  return (
    <section className="lumo-card lumo-hero-ambient p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2.5 min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone={hubOnline ? "safe" : hasHub ? "warn" : "offline"}
                label={
                  hubOnline
                    ? "LUMO Hub sẵn sàng phát"
                    : hasHub
                      ? "Tự đồng bộ khi Hub có mạng"
                      : "Chưa ghép LUMO Hub"
                }
              />
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary tabular-nums">
                <Radio aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink" />
                <span>Tổng thời lượng {formatDurationSec(totalMs)}</span>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug text-balance">
              Studio Lời Nhắn Gia Đình
            </h1>
          </div>

          <div className="sm:hidden shrink-0">{progressRing}</div>
        </div>

        <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed text-pretty">
          Thu giọng nói ấm áp của con cháu (tối đa 30 giây) để LUMO Hub tự phát cho ba mẹ theo lịch nhắc hoặc khi chạm nút giữa.
        </p>

        <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
          <TouchButton size="md" onClick={onQuickRecordNext}>
            {count < 4 ? (
              <>
                <Mic aria-hidden="true" className="h-4 w-4" />
                <span>{count === 0 ? "Thu lời nhắn đầu tiên" : "Thu mục tiếp theo"}</span>
              </>
            ) : (
              <>
                <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                <span>Đã đủ 4 mục · Xem & Sửa</span>
              </>
            )}
          </TouchButton>
          {count > 0 ? (
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              Đã đồng bộ {syncedCount}/{count} bản lên Hub
            </span>
          ) : null}
        </div>
      </div>

      <div className="hidden sm:flex items-center justify-center px-3 shrink-0">
        {progressRing}
      </div>
    </section>
  );
}
