"use client";

import React from "react";
import clsx from "clsx";

export type DialTone = "safe" | "accent" | "warn" | "danger" | "offline";

interface TelemetryDialProps {
  title: string;
  valueText: string;
  unit?: string;
  subtitle: string;
  progressPct: number | null;
  tone: DialTone;
  ariaLabel: string;
  onClick?: () => void;
}

const RADIUS = 37;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const STROKE_MAP: Record<DialTone, string> = {
  safe: "stroke-safe-ink",
  accent: "stroke-accent-ink",
  warn: "stroke-warn-ink",
  danger: "stroke-danger-ink",
  offline: "stroke-offline",
};

const TEXT_MAP: Record<DialTone, string> = {
  safe: "text-safe-ink",
  accent: "text-accent-ink",
  warn: "text-warn-ink",
  danger: "text-danger-ink",
  offline: "text-ink-muted",
};

export function TelemetryDial({
  title,
  valueText,
  unit,
  subtitle,
  progressPct,
  tone,
  ariaLabel,
  onClick,
}: TelemetryDialProps) {
  const clamped =
    progressPct !== null && Number.isFinite(progressPct)
      ? Math.max(0, Math.min(100, Math.round(progressPct)))
      : 0;
  const dashOffset =
    progressPct === null ? CIRCUMFERENCE : CIRCUMFERENCE * (1 - clamped / 100);

  const content = (
    <>
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPct === null ? 0 : clamped}
        className="relative h-[72px] w-[72px] sm:h-[86px] sm:w-[86px] shrink-0 flex items-center justify-center"
      >
        <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="46"
            cy="46"
            r={RADIUS}
            fill="none"
            strokeWidth="7.5"
            className="stroke-border"
          />
          <circle
            cx="46"
            cy="46"
            r={RADIUS}
            fill="none"
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            className={clsx("lumo-dial-progress", STROKE_MAP[tone])}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
          <span
            className={clsx(
              "text-sm sm:text-base font-bold leading-none tabular-nums",
              progressPct === null ? "text-ink-muted" : TEXT_MAP[tone]
            )}
          >
            {valueText}
          </span>
          {unit ? (
            <span className="text-[10px] font-semibold text-ink-muted mt-0.5 leading-none">
              {unit}
            </span>
          ) : null}
        </div>
      </div>

      <div className="min-w-0 w-full space-y-0.5">
        <p className="text-[11px] sm:text-xs font-bold text-ink leading-tight">{title}</p>
        <p className="text-[10.5px] sm:text-[11px] font-medium text-ink-secondary leading-tight">{subtitle}</p>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className="lumo-subcard lumo-pressable lumo-card-interactive px-1.5 sm:px-2.5 py-2.5 sm:py-3 flex flex-col items-center text-center gap-2 min-w-0 w-full"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="lumo-subcard px-1.5 sm:px-2.5 py-2.5 sm:py-3 flex flex-col items-center text-center gap-2 min-w-0">
      {content}
    </div>
  );
}
