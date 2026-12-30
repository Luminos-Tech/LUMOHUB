"use client";

import React, { useEffect, useState } from "react";
import { Mic, Send, Type } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { QuickVoiceSummary, type AudioCodec, type VoiceRead } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { hapticFeedback } from "@/lib/haptics";
import { pushToast } from "@/stores/ui-store";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { TouchButton } from "@/components/ui/TouchButton";
import { QuickSpeakVoiceTab } from "@/app/(family)/binh-an/_components/QuickSpeakVoiceTab";

interface QuickSpeakSheetProps {
  open: boolean;
  householdId: number;
  hubId: number | null;
  codec?: AudioCodec;
  voices: VoiceRead[];
  quickVoices: QuickVoiceSummary[];
  onVoicesChanged: () => Promise<void>;
  onClose: () => void;
}

const SPEAK_MODES = [
  { value: "tts", label: "Gõ chữ", icon: <Type aria-hidden="true" className="h-3.5 w-3.5" /> },
  { value: "voice", label: "Ghi âm", icon: <Mic aria-hidden="true" className="h-3.5 w-3.5" /> },
] as const;

export function QuickSpeakSheet({
  open,
  householdId,
  hubId,
  codec = "pcm_24k",
  voices,
  quickVoices,
  onVoicesChanged,
  onClose,
}: QuickSpeakSheetProps) {
  const [tab, setTab] = useState<"tts" | "voice">("tts");
  const [text, setText] = useState("Ba mẹ ơi, nhớ uống nước ấm và nghỉ ngơi nhé!");
  const [submitting, setSubmitting] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState<{
    mode: "tts" | "voice_slot";
    voiceId?: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setQuietConfirm(null);
  }, [open]);

  const sendPayload = async (
    mode: "tts" | "voice_slot",
    overrideQuietHours: boolean,
    voiceId?: number
  ) => {
    if (!hubId) {
      setErrorMsg("Bạn cần ghép nối LUMO Hub trước khi gửi lời hỏi thăm.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiClient.speakNow(hubId, {
        mode,
        text: mode === "tts" ? text.trim() : null,
        voice_message_id: mode === "voice_slot" ? voiceId ?? null : null,
        override_quiet_hours: overrideQuietHours,
      });
      setQuietConfirm(null);
      if (mode === "tts") setText("");
      hapticFeedback.success();
      pushToast("Đã gửi tới LUMO Hub", "success");
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm({ mode, voiceId });
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : "Chưa gửi được lời hỏi thăm.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SettingsSheet open={open} title="Nói qua Hub" onClose={onClose}>
      <div className="space-y-4">
        <SegmentedControl
          layoutId="quick-speak-tab"
          ariaLabel="Cách nói qua Hub"
          fullWidth
          size="sm"
          options={SPEAK_MODES}
          value={tab}
          onChange={(next) => {
            setTab(next);
            setErrorMsg(null);
          }}
        />

        <AnimatePresence mode="wait" initial={false}>
          {tab === "tts" ? (
            <motion.div
              key="speak-tts"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              className="space-y-3"
            >
              <textarea
                id="quick-speak-text"
                aria-label="Nội dung gửi qua LUMO Hub"
                rows={3}
                maxLength={300}
                placeholder="Nhập lời nhắn..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full rounded-subcard border border-border bg-surface px-3.5 py-2.5 text-base sm:text-sm text-ink"
              />
              <div className="flex justify-end">
                <TouchButton
                  size="sm"
                  loading={submitting}
                  disabled={!text.trim()}
                  onClick={() => void sendPayload("tts", false)}
                >
                  <Send aria-hidden="true" className="h-4 w-4" />
                  <span>Phát</span>
                </TouchButton>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="speak-voice"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            >
              <QuickSpeakVoiceTab
                householdId={householdId}
                hubId={hubId}
                codec={codec}
                voices={voices}
                quickVoices={quickVoices}
                busy={submitting}
                onBusyChange={setSubmitting}
                onError={(msg) => setErrorMsg(msg)}
                onVoicesChanged={onVoicesChanged}
                onSendVoiceId={(id) => sendPayload("voice_slot", false, id)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {quietConfirm ? (
          <div className="rounded-subcard bg-warn-soft p-3.5 space-y-2.5">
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

        {errorMsg ? (
          <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger-ink">
            {errorMsg}
          </p>
        ) : null}
      </div>
    </SettingsSheet>
  );
}
