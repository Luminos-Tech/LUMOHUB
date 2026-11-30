import React from "react";
import { TouchButton } from "@/components/ui/TouchButton";

interface EmptyStateCardProps {
  title: string;
  description: string;
  ctaLabel: string;
  onAction: () => void;
  icon?: React.ReactNode;
}

export function EmptyStateCard({
  title,
  description,
  ctaLabel,
  onAction,
  icon,
}: EmptyStateCardProps) {
  return (
    <section className="lumo-card p-5 sm:p-7 text-center flex flex-col items-center gap-3.5">
      {icon ? (
        <div
          aria-hidden="true"
          className="h-11 w-11 rounded-full bg-accent-soft text-accent flex items-center justify-center"
        >
          {icon}
        </div>
      ) : null}
      <div className="space-y-1.5 max-w-md">
        <h2 className="text-base font-bold text-ink text-balance">{title}</h2>
        <p className="text-sm text-ink-secondary leading-relaxed text-pretty">{description}</p>
      </div>
      <TouchButton size="md" onClick={onAction}>
        {ctaLabel}
      </TouchButton>
    </section>
  );
}
