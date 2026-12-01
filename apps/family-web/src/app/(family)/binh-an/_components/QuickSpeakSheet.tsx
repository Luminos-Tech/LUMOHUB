"use client";

import React, { useEffect, useId, useState } from "react";
import { Send, Volume2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { QuickVoiceSummary } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { TouchButton } from "@/components/ui/TouchButton";

interface QuickSpeakSheetProps {
  open: boolean;
  hubId: number | null;
  quickVoices: QuickVoiceSummary[];
  onClose: () => void;
}

export function QuickSpeakSheet({
  open,
  hubId,
  quickVoices,
  onClose,
}: QuickSpeakSheetProps) {
  const titleId = useId();
  const [text, setText] = useState("Ba mẹ ơi, nhớ uống nước ấm và nghỉ ngơi nhé!");
  const [submitting, setSubmitting] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState<{
    mode: "tts" | "voice_slot";
    voiceId?: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const sendPayload = async (
    mode: "tts" | "voice_slot",
    overrideQuietHours: boolean,
    voiceId?: number
  ) => {
    if (!hubId) {
      setFeedback({ type: "err", msg: "Bạn cần ghép nối LUMO Hub trước khi gửi lời hỏi thăm." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiClient.speakNow(hubId, {
        mode,
        text: mode === "tts" ? text.trim() : null,
        voice_message_id: mode === "voice_slot" ? voiceId ?? null : null,
        override_quiet_hours: overrideQuietHours,
      });
      setQuietConfirm(null);
      setFeedback({ type: "ok", msg: "Đã gửi lời hỏi thăm tới LUMO Hub." });
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm({ mode, voiceId });
      } else {
        setFeedback({
          type: "err",
          msg: err instanceof ApiError ? err.message : "Chưa gửi được lời hỏi thăm.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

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
              className="lumo-card w-full sm:max-w-lg max-h-[88dvh] flex flex-col overflow-hidden rounded-t-[20px] rounded-b-none sm:rounded-card"
            >
              <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-border bg-surface shrink-0">
                <h2 id={titleId} className="text-base sm:text-lg font-bold text-ink truncate">
                  Gửi lời hỏi thăm về Hub
                </h2>
                <button
                  type="button"
                  aria-label="Đóng hộp thoại gửi lời hỏi thăm"
                  onClick={onClose}
                  className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-btn text-ink-secondary hover:bg-bg-muted shrink-0"
                >
                  <X aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>

              <div className="overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4">
                <div className="space-y-2">
                  <label htmlFor="quick-speak-text" className="block text-sm font-semibold text-ink">
                    Nhắn bằng giọng đọc LUMO (tối đa 300 chữ)
                  </label>
                  <textarea
                    id="quick-speak-text"
                    rows={3}
                    maxLength={300}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="w-full rounded-subcard border border-border bg-surface px-3.5 py-2.5 text-base text-ink"
                  />
                  <TouchButton
                    size="lg"
                    fullWidth
                    loading={submitting}
                    disabled={!text.trim()}
                    onClick={() => void sendPayload("tts", false)}
                  >
                    <Send aria-hidden="true" className="h-4 w-4" />
                    <span>Phát ngay lên Hub</span>
                  </TouchButton>
                </div>

                {quickVoices.length > 0 ? (
                  <div className="pt-2 border-t border-border space-y-2">
                    <p className="text-sm font-semibold text-ink-secondary">
                      Hoặc phát bản thu giọng gia đình:
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {quickVoices.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          disabled={submitting}
                          onClick={() => void sendPayload("voice_slot", false, v.id)}
                          className="lumo-pressable min-h-[44px] inline-flex items-center justify-start gap-2 rounded-btn border border-border bg-surface-elevated px-3.5 py-2 text-sm font-semibold text-ink hover:border-border-strong"
                        >
                          <Volume2 aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
                          <span className="truncate">{v.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {quietConfirm ? (
                  <div className="rounded-subcard border border-warn/40 bg-warn-soft p-4 space-y-3">
                    <p className="text-sm font-semibold text-ink">
                      Nhà ba mẹ đang trong Giờ yên tĩnh ban đêm. Bạn có chắc muốn phát lên Hub ngay bây giờ không?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <TouchButton
                        variant="primary"
                        loading={submitting}
                        onClick={() => void sendPayload(quietConfirm.mode, true, quietConfirm.voiceId)}
                      >
                        Vẫn phát ngay
                      </TouchButton>
                      <TouchButton variant="secondary" onClick={() => setQuietConfirm(null)}>
                        Để sau
                      </TouchButton>
                    </div>
                  </div>
                ) : null}

                {feedback ? (
                  <p
                    role="status"
                    className={
                      feedback.type === "ok"
                        ? "rounded-subcard bg-safe-soft px-3.5 py-2.5 text-sm font-semibold text-safe-ink"
                        : "rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger-ink"
                    }
                  >
                    {feedback.msg}
                  </p>
                ) : null}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </ModalPortal>
  );
}
