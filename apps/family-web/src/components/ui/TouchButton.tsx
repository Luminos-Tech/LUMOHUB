import React from "react";
import clsx from "clsx";

type Variant = "primary" | "secondary" | "danger" | "safe" | "ghost";
type Size = "sm" | "md" | "lg";

export interface TouchButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "bg-accent text-on-accent hover:bg-accent-hover border border-transparent shadow-lumo-card",
  secondary:
    "bg-surface text-ink hover:bg-bg-muted border border-border",
  danger:
    "bg-danger text-on-accent hover:opacity-95 border border-transparent shadow-lumo-card",
  safe:
    "bg-safe text-on-accent hover:opacity-95 border border-transparent shadow-lumo-card",
  ghost:
    "bg-transparent text-ink-secondary hover:bg-bg-muted border border-transparent",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "min-h-[36px] px-3 py-1.5 text-xs font-semibold",
  md: "min-h-[44px] px-3.5 py-2 text-sm font-semibold",
  lg: "min-h-[46px] px-4 py-2.5 text-sm sm:text-[15px] font-semibold",
};

export function TouchButton({
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: TouchButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(
        "lumo-pressable inline-flex items-center justify-center gap-1.5 rounded-btn leading-tight select-none disabled:opacity-55",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className
      )}
      {...rest}
    >
      {loading ? "Đang xử lý..." : children}
    </button>
  );
}
