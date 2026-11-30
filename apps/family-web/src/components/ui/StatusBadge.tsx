import React from "react";
import clsx from "clsx";

export type BadgeTone = "safe" | "warn" | "danger" | "offline" | "accent";

interface StatusBadgeProps {
  tone: BadgeTone;
  label: string;
  pulse?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  safe: "bg-safe-soft text-safe-ink border-safe/25",
  warn: "bg-warn-soft text-warn-ink border-warn/30",
  danger: "bg-danger-soft text-danger-ink border-danger/30",
  offline: "bg-offline-soft text-ink-secondary border-offline/30",
  accent: "bg-accent-soft text-accent-ink border-accent/25",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  safe: "bg-safe-ink",
  warn: "bg-warn-ink",
  danger: "bg-danger-ink",
  offline: "bg-offline",
  accent: "bg-accent-ink",
};

export function StatusBadge({
  tone,
  label,
  pulse = false,
  className,
}: StatusBadgeProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap shrink-0",
        TONE_CLASSES[tone],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={clsx(
          "h-1.5 w-1.5 shrink-0 rounded-full",
          DOT_CLASSES[tone],
          pulse && "lumo-pulse-dot"
        )}
      />
      <span>{label}</span>
    </span>
  );
}
