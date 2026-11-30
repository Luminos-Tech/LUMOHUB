"use client";

import React from "react";
import clsx from "clsx";
import { Zap } from "lucide-react";

interface BatteryRingGaugeProps {
  pct: number | null;
  charging?: boolean;
  size?: number;
  label: string;
}

const RADIUS = 18;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function BatteryRingGauge({
  pct,
  charging = false,
  size = 48,
  label,
}: BatteryRingGaugeProps) {
  const clamped = pct !== null ? Math.max(0, Math.min(100, pct)) : null;
  const dashOffset =
    clamped !== null ? CIRCUMFERENCE * (1 - clamped / 100) : CIRCUMFERENCE;

  const strokeClass =
    clamped === null
      ? "stroke-offline"
      : clamped < 20
        ? "stroke-danger"
        : !charging && clamped < 35
          ? "stroke-warn"
          : "stroke-safe";

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped ?? 0}
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 44 44"
        width={size}
        height={size}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="22"
          cy="22"
          r={RADIUS}
          fill="none"
          strokeWidth="4"
          className="stroke-bg-muted"
        />
        <circle
          cx="22"
          cy="22"
          r={RADIUS}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          className={clsx("transition-[stroke-dashoffset] duration-200", strokeClass)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center text-[11px] font-bold leading-none text-ink tabular-nums">
        <span>{clamped !== null ? `${clamped}%` : "--"}</span>
        {charging ? (
          <Zap aria-hidden="true" className="h-2.5 w-2.5 text-safe mt-0.5" />
        ) : null}
      </span>
    </div>
  );
}
