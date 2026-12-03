"use client";

import React from "react";
import clsx from "clsx";

export type DialTone = "safe" | "accent" | "power" | "warn" | "danger" | "offline";

interface TelemetryDialProps {
  title: string;
  valueText: string;
  unit?: string;
  subtitle: string;
  progressPct: number | null;
  tone: DialTone;
  ariaLabel: string;
  onDark?: boolean;
  onClick?: () => void;
}

const RADIUS = 37;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const STROKE_MAP: Record<DialTone, string> = {
  safe: "stroke-safe-ink",
  accent: "stroke-accent-ink",
  power: "stroke-power-ink",
  warn: "stroke-warn-ink",
  danger: "stroke-danger-ink",
  offline: "stroke-border-strong",
};

const DARK_STROKE_MAP: Record<DialTone, string> = {
  safe: "stroke-hero-safe",
  accent: "stroke-hero-accent",
  power: "stroke-hero-power",
  warn: "stroke-hero-warn",
  danger: "stroke-hero-danger",
  offline: "stroke-hero-subtext",
};

const TEXT_MAP: Record<DialTone, string> = {
  safe: "text-safe-ink",
  accent: "text-accent-ink",
  power: "text-power-ink",
  warn: "text-warn-ink",
  danger: "text-danger-ink",
  offline: "text-ink-muted",
};

const DARK_TEXT_MAP: Record<DialTone, string> = {
  safe: "text-hero-safe",
  accent: "text-hero-accent",
  power: "text-hero-power",
  warn: "text-hero-warn",
  danger: "text-hero-danger",
  offline: "text-hero-subtext",
};

export function TelemetryDial({
  title,
  valueText,
  unit,
  subtitle,
  progressPct,
  tone,
  ariaLabel,
  onDark = false,
  onClick,
}: TelemetryDialProps) {
  const isOffline = tone === "offline";
  const clamped =
    progressPct !== null && Number.isFinite(progressPct)
      ? Math.max(0, Math.min(100, Math.round(progressPct)))
      : 0;
  const dashOffset =
    isOffline ? 0 : progressPct === null ? CIRCUMFERENCE : CIRCUMFERENCE * (1 - clamped / 100);

  const strokeCls = onDark ? DARK_STROKE_MAP[tone] : STROKE_MAP[tone];
  const valueColorCls =
    isOffline || progressPct === null
      ? onDark
        ? "text-hero-subtext opacity-80"
        : "text-ink-muted opacity-75"
      : onDark
        ? DARK_TEXT_MAP[tone]
        : TEXT_MAP[tone];

  const content = (
    <>
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isOffline || progressPct === null ? 0 : clamped}
        className="relative h-[72px] w-[72px] sm:h-[86px] sm:w-[86px] shrink-0 flex items-center justify-center"
      >
        <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="46"
            cy="46"
            r={RADIUS}
            fill="none"
            strokeWidth="7.5"
            className={onDark ? "stroke-hero-track" : "stroke-bg-muted"}
          />
          <circle
            cx="46"
            cy="46"
            r={RADIUS}
            fill="none"
            strokeWidth="7.5"
            strokeLinecap={isOffline ? "butt" : "round"}
            strokeDasharray={isOffline ? "5 5" : CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            className={clsx(
              "lumo-dial-progress",
              strokeCls,
              isOffline && (onDark ? "opacity-60" : "opacity-85")
            )}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
          <span
            className={clsx(
              "text-sm sm:text-base font-bold leading-none tabular-nums",
              valueColorCls
            )}
          >
            {valueText}
          </span>
          {unit ? (
            <span
              className={clsx(
                "text-[10px] font-semibold mt-0.5 leading-none",
                onDark ? "text-hero-subtext" : "text-ink-muted"
              )}
            >
              {unit}
            </span>
          ) : null}
        </div>
      </div>

      <div className="min-w-0 w-full space-y-1">
        <p className={clsx("text-[11px] sm:text-xs font-bold leading-tight", onDark ? "text-hero-text" : "text-ink")}>
          {title}
        </p>
        {isOffline ? (
          <p className="leading-none">
            <span className="inline-block rounded-full bg-offline-badge-bg px-2 py-0.5 text-[10px] font-bold text-offline-badge-fg leading-tight">
              {subtitle}
            </span>
          </p>
        ) : (
          <p className={clsx("text-[10.5px] sm:text-[11px] font-semibold leading-tight", onDark ? DARK_TEXT_MAP[tone] : TEXT_MAP[tone])}>
            {subtitle}
          </p>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={clsx(
          "lumo-pressable rounded-subcard px-1.5 sm:px-2 py-2.5 flex flex-col items-center text-center gap-2 min-w-0 w-full transition-colors",
          onDark ? "hover:bg-hero-tray/75" : "hover:bg-bg-muted/65"
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <div className="px-1.5 sm:px-2 py-2.5 flex flex-col items-center text-center gap-2 min-w-0">
      {content}
    </div>
  );
}
