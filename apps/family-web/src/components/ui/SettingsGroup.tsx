"use client";

import React from "react";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import { type BadgeTone, StatusBadge } from "@/components/ui/StatusBadge";

interface SettingsGroupProps {
  title: string;
  children: React.ReactNode;
}

export function SettingsGroup({ title, children }: SettingsGroupProps) {
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-ink-muted">
        {title}
      </h2>
      <div className="lumo-card overflow-hidden divide-y divide-border">{children}</div>
    </section>
  );
}

interface SettingsRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: { tone: BadgeTone; label: string };
  onClick: () => void;
  highlight?: boolean;
}

export function SettingsRow({
  icon,
  title,
  subtitle,
  badge,
  onClick,
  highlight = false,
}: SettingsRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "lumo-pressable w-full min-h-[64px] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-surface-elevated",
        highlight && "bg-accent-soft/35"
      )}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="h-10 w-10 rounded-subcard bg-accent-soft text-accent flex items-center justify-center shrink-0">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-base font-semibold text-ink truncate">{title}</p>
          {subtitle ? (
            <p className="text-sm text-ink-secondary truncate">{subtitle}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {badge ? <StatusBadge tone={badge.tone} label={badge.label} /> : null}
        <ChevronRight aria-hidden="true" className="h-4 w-4 text-ink-muted" />
      </div>
    </button>
  );
}
