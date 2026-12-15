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
            className="fixed inset-0 z-[60] lumo-backdrop p-3 sm:p-5 flex items-center justify-center overscroll-contain"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="lumo-modal-surface w-full max-w-[460px] sm:max-w-[500px] max-h-[86dvh] flex flex-col overflow-hidden rounded-card"
            >
              <div className="lumo-modal-header flex items-center justify-between gap-3 px-4 sm:px-5 py-3 shrink-0">
                <div className="min-w-0">
                  <h2 id={titleId} className="text-base font-bold text-ink truncate leading-snug">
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
                  className="h-9 w-9 -mr-1 inline-flex items-center justify-center rounded-full text-ink-secondary hover:bg-bg-muted/80 hover:text-ink transition-colors shrink-0"
                >
                  <X aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>

              <div className="overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3.5">
                {children}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ModalPortal>
  );
}
