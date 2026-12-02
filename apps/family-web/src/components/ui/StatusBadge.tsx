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
  safe: "bg-safe-soft text-safe-ink",
  warn: "bg-warn-soft text-warn-ink",
  danger: "bg-danger-soft text-danger-ink",
  offline: "bg-offline-badge-bg text-offline-badge-fg",
  accent: "bg-accent-soft text-accent-ink",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  safe: "bg-safe-ink ring-[3px] ring-safe/25",
  warn: "bg-warn-ink",
  danger: "bg-danger-ink",
  offline: "bg-offline-badge-dot",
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
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap shrink-0",
        TONE_CLASSES[tone],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={clsx(
          "h-2 w-2 shrink-0 rounded-full",
          DOT_CLASSES[tone],
          pulse && "lumo-pulse-dot"
        )}
      />
      <span>{label}</span>
    </span>
  );
}
