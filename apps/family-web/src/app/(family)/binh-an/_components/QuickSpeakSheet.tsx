"use client";

import React, { useEffect, useId, useState } from "react";
import clsx from "clsx";
import { Mic, Send, Type, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { QuickVoiceSummary, type VoiceRead } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { ModalPortal } from "@/components/ui/ModalPortal";
import { TouchButton } from "@/components/ui/TouchButton";
import { QuickSpeakVoiceTab } from "@/app/(family)/binh-an/_components/QuickSpeakVoiceTab";

interface QuickSpeakSheetProps {
  open: boolean;
  householdId: number;
  hubId: number | null;
  voices: VoiceRead[];
  quickVoices: QuickVoiceSummary[];
  onVoicesChanged: () => Promise<void>;
  onClose: () => void;
}

export function QuickSpeakSheet({
  open,
  householdId,
  hubId,
  voices,
  quickVoices,
  onVoicesChanged,
  onClose,
}: QuickSpeakSheetProps) {
  const titleId = useId();
  const [tab, setTab] = useState<"tts" | "voice">("tts");
  const [text, setText] = useState("Ba mẹ ơi, nhớ uống nước ấm và nghỉ ngơi nhé!");
  const [submitting, setSubmitting] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState<{
    mode: "tts" | "voice_slot";
    voiceId?: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setQuietConfirm(null);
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
              <div className="lumo-modal-header flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 shrink-0">
                <h2 id={titleId} className="text-base sm:text-lg font-bold text-ink truncate">
                  Nói qua Hub
                </h2>
                <button
                  type="button"
                  aria-label="Đóng"
                  onClick={onClose}
                  className="min-h-[44px] min-w-[44px] -mr-1.5 inline-flex items-center justify-center rounded-full text-ink-secondary hover:bg-bg-muted/80 shrink-0"
                >
                  <X aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>

              <div className="overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3.5">
                <div role="tablist" aria-label="Cách nói qua Hub" className="grid grid-cols-2 gap-1 rounded-full bg-bg-muted p-1">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "tts"}
                    onClick={() => {
                      setTab("tts");
                      setFeedback(null);
                    }}
                    className={clsx(
                      "min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-full text-xs sm:text-sm font-semibold transition-colors",
                      tab === "tts" ? "bg-surface text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    <Type aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Gõ chữ</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "voice"}
                    onClick={() => {
                      setTab("voice");
                      setFeedback(null);
                    }}
                    className={clsx(
                      "min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-full text-xs sm:text-sm font-semibold transition-colors",
                      tab === "voice" ? "bg-surface text-ink shadow-sm" : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    <Mic aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Ghi âm</span>
                  </button>
                </div>

                {tab === "tts" ? (
                  <div className="space-y-3">
                    <textarea
                      id="quick-speak-text"
                      aria-label="Nội dung gửi qua LUMO Hub"
                      rows={3}
                      maxLength={300}
                      placeholder="Nhập lời nhắn..."
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base sm:text-sm text-ink"
                    />
                    <TouchButton
                      size="lg"
                      fullWidth
                      loading={submitting}
                      disabled={!text.trim()}
                      onClick={() => void sendPayload("tts", false)}
                    >
                      <Send aria-hidden="true" className="h-4 w-4" />
                      <span>Phát</span>
                    </TouchButton>
                  </div>
                ) : (
                  <QuickSpeakVoiceTab
                    householdId={householdId}
                    hubId={hubId}
                    voices={voices}
                    quickVoices={quickVoices}
                    busy={submitting}
                    onBusyChange={setSubmitting}
                    onError={(msg) => setFeedback({ type: "err", msg })}
                    onVoicesChanged={onVoicesChanged}
                    onSendVoiceId={(id) => sendPayload("voice_slot", false, id)}
                  />
                )}

                {quietConfirm ? (
                  <div className="rounded-2xl bg-warn-soft p-3.5 space-y-2.5">
                    <p className="text-sm font-semibold text-ink">
                      Đang trong Giờ yên tĩnh. Vẫn phát?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <TouchButton
                        variant="primary"
                        size="sm"
                        loading={submitting}
                        onClick={() => void sendPayload(quietConfirm.mode, true, quietConfirm.voiceId)}
                      >
                        Phát
                      </TouchButton>
                      <TouchButton size="sm" variant="secondary" onClick={() => setQuietConfirm(null)}>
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
                        ? "rounded-xl bg-safe-soft px-3.5 py-2.5 text-sm font-semibold text-safe-ink"
                        : "rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger-ink"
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
