"use client";

import React from "react";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useUiStore, type ToastVariant } from "@/stores/ui-store";

const ICON_CLS: Record<ToastVariant, string> = {
  success: "text-safe-ink",
  error: "text-danger-ink",
  warning: "text-warn-ink",
  info: "text-accent-ink",
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  const cls = clsx("h-4 w-4 shrink-0", ICON_CLS[variant]);
  if (variant === "success") return <CheckCircle2 aria-hidden="true" className={cls} />;
  if (variant === "error" || variant === "warning") return <AlertTriangle aria-hidden="true" className={cls} />;
  return <Info aria-hidden="true" className={cls} />;
}

export function ToastViewport() {
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-16 z-[75] flex flex-col items-center gap-2 px-4 pt-[env(safe-area-inset-top,0px)]"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 460, damping: 34 }}
            className="pointer-events-auto lumo-liquid-glass flex w-full max-w-[380px] items-center gap-2.5 rounded-full px-3.5 py-2.5 text-xs font-semibold text-ink"
          >
            <ToastIcon variant={t.variant} />
            <span className="flex-1 min-w-0 truncate leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Đóng thông báo"
              className="h-6 w-6 -mr-1 inline-flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-bg-muted/70 transition-colors shrink-0"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
