"use client";

import React from "react";
import clsx from "clsx";
import { Loader2 } from "lucide-react";
import { hapticFeedback } from "@/lib/haptics";

type Variant = "primary" | "warm" | "secondary" | "danger" | "safe" | "ghost";
type Size = "sm" | "md" | "lg";

export interface TouchButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  pill?: boolean;
  fullWidth?: boolean;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "bg-accent text-on-accent hover:bg-accent-hover border border-transparent shadow-sm",
  warm:
    "bg-warm-pop text-warm-pop-ink hover:opacity-95 border border-transparent shadow-sm font-bold",
  secondary:
    "bg-bg-muted text-ink hover:bg-accent-soft border border-transparent",
  danger:
    "bg-danger text-on-accent hover:opacity-95 border border-transparent",
  safe:
    "bg-safe text-on-accent hover:opacity-95 border border-transparent",
  ghost:
    "bg-transparent text-ink-secondary hover:bg-bg-muted border border-transparent",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "min-h-[44px] px-3.5 py-2 text-xs font-semibold",
  md: "min-h-[44px] px-4 py-2 text-sm font-semibold",
  lg: "min-h-[46px] px-5 py-2.5 text-sm sm:text-[15px] font-semibold",
};

export function TouchButton({
  variant = "primary",
  size = "md",
  pill,
  fullWidth = false,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  onClick,
  ...rest
}: TouchButtonProps) {
  const usePill = pill ?? (variant === "primary" || variant === "warm" || variant === "safe" || variant === "danger");
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      onClick={(e) => {
        if (!isDisabled) hapticFeedback.light();
        onClick?.(e);
      }}
      className={clsx(
        "lumo-pressable inline-flex items-center justify-center gap-1.5 leading-tight select-none disabled:opacity-55",
        usePill ? "rounded-full" : "rounded-btn",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin shrink-0" /> : null}
      {children}
    </button>
  );
}
