import React from "react";
import clsx from "clsx";

function initialsFromName(name: string | null | undefined): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "L";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  const first = parts[0].slice(0, 1);
  const last = parts[parts.length - 1].slice(0, 1);
  return `${first}${last}`.toUpperCase();
}

export function UserAvatar({
  fullName,
  size = "md",
  active = false,
  onDark = false,
}: {
  fullName?: string | null;
  size?: "sm" | "md" | "lg";
  active?: boolean;
  onDark?: boolean;
}) {
  const sizeClass =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
        ? "h-12 w-12 text-base"
        : "h-9 w-9 text-sm";

  return (
    <span
      aria-hidden="true"
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold transition-colors",
        sizeClass,
        onDark
          ? "bg-hero-tray text-hero-text border lumo-hero-divider"
          : active
            ? "bg-accent text-on-accent"
            : "bg-accent-soft text-accent-ink border border-border-strong"
      )}
    >
      {initialsFromName(fullName)}
    </span>
  );
}
