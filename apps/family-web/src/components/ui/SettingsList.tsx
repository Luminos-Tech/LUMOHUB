"use client";

import React from "react";
import Link from "next/link";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import { hapticFeedback } from "@/lib/haptics";
import { normalizeFamilyRoute } from "@/stores/ui-store";
import { FamilyLink } from "@/components/layout/FamilyLink";

export function SettingsSection({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={clsx("space-y-1.5", className)}>
      {title ? (
        <h2 className="px-1 text-xs font-semibold text-ink-muted">{title}</h2>
      ) : null}
      <div className="lumo-group divide-y divide-border overflow-hidden">{children}</div>
    </section>
  );
}

interface SettingsRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  nowrapTitle?: boolean;
  trailing?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function SettingsRow({
  icon,
  title,
  subtitle,
  nowrapTitle = false,
  trailing,
  onClick,
  danger = false,
  disabled = false,
}: SettingsRowProps) {
  const rightNode =
    trailing !== undefined ? (
      trailing
    ) : onClick ? (
      <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0" />
    ) : null;

  const content = (
    <>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span
          aria-hidden="true"
          className={clsx(
            "flex h-5 w-5 items-center justify-center shrink-0",
            danger ? "text-danger-ink" : "text-ink-secondary"
          )}
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className={clsx("text-sm font-semibold leading-snug", nowrapTitle && "whitespace-nowrap", danger ? "text-danger-ink" : "text-ink")}>
            {title}
          </p>
          {subtitle ? (
            <p className="text-xs text-ink-secondary truncate mt-0.5">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {rightNode ? <div className="shrink-0">{rightNode}</div> : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          hapticFeedback.light();
          onClick();
        }}
        className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-bg-muted/50 transition-colors disabled:opacity-55 active:opacity-80"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3">
      {content}
    </div>
  );
}

export function IconActionButton({
  label,
  onClick,
  href,
  children,
  className,
  disabled = false,
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const cls = clsx(
    "h-11 w-11 inline-flex items-center justify-center rounded-full text-ink-secondary hover:bg-bg-muted hover:text-ink transition-colors shrink-0 lumo-pressable disabled:opacity-45",
    className
  );
  if (href) {
    const familyRoute = normalizeFamilyRoute(href);
    if (familyRoute) {
      return (
        <FamilyLink href={familyRoute} aria-label={label} title={label} className={cls}>
          {children}
        </FamilyLink>
      );
    }
    return (
      <Link href={href} aria-label={label} title={label} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cls}
    >
      {children}
    </button>
  );
}
