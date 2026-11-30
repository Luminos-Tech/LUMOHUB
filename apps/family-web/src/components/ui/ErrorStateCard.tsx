import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { TouchButton } from "@/components/ui/TouchButton";

interface ErrorStateCardProps {
  title?: string;
  message: string;
  onRetry: () => void;
}

export function ErrorStateCard({
  title = "Chưa tải được dữ liệu",
  message,
  onRetry,
}: ErrorStateCardProps) {
  return (
    <section
      role="alert"
      className="lumo-card p-6 border-danger/35 flex flex-col items-start gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          aria-hidden="true"
          className="h-6 w-6 text-danger shrink-0 mt-0.5"
        />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-ink">{title}</h2>
          <p className="text-sm text-ink-secondary">{message}</p>
        </div>
      </div>
      <TouchButton variant="secondary" onClick={onRetry}>
        <RefreshCw aria-hidden="true" className="h-4 w-4" />
        <span>Thử tải lại</span>
      </TouchButton>
    </section>
  );
}
