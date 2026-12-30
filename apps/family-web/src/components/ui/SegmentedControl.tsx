"use client";

import React from "react";
import clsx from "clsx";
import { motion } from "motion/react";
import { hapticFeedback } from "@/lib/haptics";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  ariaLabel: string;
  size?: "sm" | "md";
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  size = "md",
  fullWidth = false,
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  const btnHeightCls = size === "sm" ? "min-h-[32px] px-3 text-xs" : "min-h-[38px] px-3.5 text-xs sm:text-sm";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={clsx(
        fullWidth ? "grid grid-flow-col auto-cols-fr w-full" : "inline-grid grid-flow-col auto-cols-fr",
        "gap-0.5 rounded-full bg-bg-muted p-1 border border-border/60",
        className
      )}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        const isDisabled = disabled || opt.disabled;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="tab"
            aria-selected={selected}
            disabled={isDisabled}
            onClick={() => {
              if (!selected && !isDisabled) {
                hapticFeedback.light();
                onChange(opt.value);
              }
            }}
            className={clsx(
              "relative isolate inline-flex items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-colors active:scale-[0.97] disabled:opacity-45",
              btnHeightCls,
              selected ? "text-ink" : "text-ink-secondary hover:text-ink"
            )}
          >
            {selected ? (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 480, damping: 36 }}
                className="absolute inset-0 rounded-full bg-surface shadow-lumo-card -z-10"
              />
            ) : null}
            {opt.icon ? <span className="shrink-0 flex items-center">{opt.icon}</span> : null}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
