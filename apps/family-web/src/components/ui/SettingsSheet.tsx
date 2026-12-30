"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { hapticFeedback } from "@/lib/haptics";
import { useUiStore } from "@/stores/ui-store";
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
  const dragControls = useDragControls();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    useUiStore.getState().incrementSheetCount();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      useUiStore.getState().decrementSheetCount();
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <ModalPortal lockScroll={open}>
      <AnimatePresence>
        {open ? (
          <motion.div
            key="lumo-sheet-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="fixed inset-0 z-[60] lumo-backdrop p-0 sm:p-5 flex items-end sm:items-center justify-center overscroll-contain"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            <motion.div
              key="lumo-sheet-panel"
              initial={isMobile ? { y: "100%", opacity: 0.92 } : { opacity: 0, y: 16, scale: 0.96 }}
              animate={isMobile ? { y: 0, opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={isMobile ? { y: "100%", opacity: 0.7 } : { opacity: 0, y: 10, scale: 0.97 }}
              transition={
                isMobile
                  ? { type: "spring", stiffness: 420, damping: 38, mass: 0.9 }
                  : { type: "spring", stiffness: 440, damping: 36 }
              }
              drag={isMobile ? "y" : false}
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.35 }}
              onDragEnd={(_, info) => {
                if (isMobile && (info.offset.y > 90 || info.velocity.y > 420)) {
                  hapticFeedback.light();
                  onClose();
                }
              }}
              className="lumo-modal-surface w-full sm:max-w-[500px] max-h-[90dvh] sm:max-h-[86dvh] flex flex-col overflow-hidden rounded-t-[30px] rounded-b-none sm:rounded-[26px]"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                onPointerDown={(e) => {
                  if (isMobile) dragControls.start(e);
                }}
                className="flex shrink-0 flex-col touch-none sm:touch-auto cursor-grab active:cursor-grabbing sm:cursor-default"
              >
                <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
                  <div className="h-1.5 w-11 rounded-full lumo-sheet-handle" />
                </div>
                <div className="lumo-modal-header flex items-center justify-between gap-3 px-4 sm:px-5 py-3">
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
                    onClick={() => {
                      hapticFeedback.light();
                      onClose();
                    }}
                    className="h-8 w-8 -mr-0.5 inline-flex items-center justify-center rounded-full bg-bg-muted/80 text-ink-secondary hover:bg-bg-muted hover:text-ink transition-transform active:scale-90 shrink-0"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto no-scrollbar overscroll-contain px-4 sm:px-5 pt-4 pb-[calc(24px+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-4">
                {children}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ModalPortal>
  );
}
