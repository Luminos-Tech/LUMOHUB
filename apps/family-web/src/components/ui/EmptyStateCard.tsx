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
    <section className="lumo-card p-6 sm:p-8 text-center flex flex-col items-center gap-4">
      {icon ? (
        <div
          aria-hidden="true"
          className="h-12 w-12 rounded-full bg-accent-soft text-accent flex items-center justify-center"
        >
          {icon}
        </div>
      ) : null}
      <div className="space-y-1.5 max-w-md">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        <p className="text-base text-ink-secondary">{description}</p>
      </div>
      <TouchButton size="lg" onClick={onAction}>
        {ctaLabel}
      </TouchButton>
    </section>
  );
}
