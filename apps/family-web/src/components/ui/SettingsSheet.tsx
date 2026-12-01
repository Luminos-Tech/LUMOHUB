"use client";

import React, { useEffect, useId } from "react";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { ModalPortal } from "@/components/ui/ModalPortal";

interface SettingsSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function SettingsSheet({
  open,
  title,
  subtitle,
  onClose,
  children,
}: SettingsSheetProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <ModalPortal lockScroll={open}>
      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="fixed inset-0 z-[60] lumo-backdrop p-0 sm:p-4 flex items-end sm:items-center justify-center overscroll-contain"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.985 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="lumo-card w-full sm:max-w-xl max-h-[88dvh] flex flex-col overflow-hidden rounded-t-[20px] rounded-b-none sm:rounded-card"
            >
              <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-border bg-surface shrink-0">
                <div className="min-w-0">
                  <h2 id={titleId} className="text-base sm:text-lg font-bold text-ink truncate">
                    {title}
                  </h2>
                  {subtitle ? (
                    <p className="text-xs text-ink-secondary mt-0.5 truncate">{subtitle}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  aria-label={`Đóng ${title}`}
                  onClick={onClose}
                  className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-btn text-ink-secondary hover:bg-bg-muted shrink-0"
                >
                  <X aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>

              <div className="overflow-y-auto overscroll-contain px-4 sm:px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4">
                {children}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ModalPortal>
  );
}
