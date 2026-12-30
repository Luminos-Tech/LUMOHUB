"use client";

import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Mic, RotateCcw, Square } from "lucide-react";
import type { AudioCodec } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { hapticFeedback } from "@/lib/haptics";
import { formatDurationSec } from "@lumohub/family-shared";
import { pushToast } from "@/stores/ui-store";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { TouchButton } from "@/components/ui/TouchButton";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";

interface CustomVoiceSheetProps {
  open: boolean;
  householdId: number;
  codec: AudioCodec;
  isOffline: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function CustomVoiceSheet({
  open,
  householdId,
  codec,
  isOffline,
  onClose,
  onSaved,
}: CustomVoiceSheetProps) {
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const targetRate = codec === "pcm_16k" ? 16000 : 24000;

  const [title, setTitle] = useState("Lời nhắn thêm");
  const [draft, setDraft] = useState<{ blob: Blob; previewUrl: string; durationMs: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const draftUrlRef = useRef<string | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const clearDraft = () => {
    if (draftUrlRef.current) {
      URL.revokeObjectURL(draftUrlRef.current);
      draftUrlRef.current = null;
    }
    setDraft(null);
  };

  useEffect(() => () => {
    if (draftUrlRef.current) URL.revokeObjectURL(draftUrlRef.current);
  }, []);

  const recorder = useVoiceRecorder({
    maxSeconds,
    onRecorded: async (rawBlob) => {
      const fallbackMs = startedAtRef.current ? Math.max(1000, Date.now() - startedAtRef.current) : 1000;
      startedAtRef.current = null;
      clearDraft();
      const previewUrl = URL.createObjectURL(rawBlob);
      draftUrlRef.current = previewUrl;
      setDraft({ blob: rawBlob, previewUrl, durationMs: fallbackMs });
      setErrorMsg(null);
      const probe = new Audio(previewUrl);
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          const exactMs = Math.round(probe.duration * 1000);
          setDraft((cur) => (cur && cur.previewUrl === previewUrl ? { ...cur, durationMs: exactMs } : cur));
        }
      };
    },
    onError: (msg) => {
      startedAtRef.current = null;
      setErrorMsg(msg);
    },
  });

  const handleClose = () => {
    recorder.cancel();
    clearDraft();
    setTitle("Lời nhắn thêm");
    setErrorMsg(null);
    onClose();
  };

  const handleSave = async () => {
    if (!draft) return;
    if (isOffline) {
      setErrorMsg("Cần kết nối mạng để gửi lên Hub.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const cleanTitle = title.trim() || "Lời nhắn thêm";
      const wavBlob = await convertBlobToPcmWav(draft.blob, targetRate);
      await apiClient.uploadVoice(householdId, "custom", cleanTitle, wavBlob, codec);
      await onSaved();
      hapticFeedback.success();
      pushToast("Đã lưu lời nhắn mới", "success");
      handleClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa lưu được lời nhắn.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSheet open={open} title="Ghi âm lời nhắn" onClose={handleClose}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="custom-voice-title" className="block text-xs font-semibold text-ink-muted">
            Tên lời nhắn
          </label>
          <input
            id="custom-voice-title"
            type="text"
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Nhắc ba uống nước..."
            className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3.5 text-sm font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>

        <div className="py-3 flex flex-col items-center gap-3 border-t border-border">
          <button
            type="button"
            disabled={busy || isOffline}
            aria-label={recorder.recording ? "Dừng ghi âm" : "Bắt đầu ghi âm"}
            onClick={() => {
              if (recorder.recording) {
                recorder.stop();
              } else {
                setErrorMsg(null);
                startedAtRef.current = Date.now();
                void recorder.start();
              }
            }}
            className={clsx(
              "lumo-pressable h-16 w-16 rounded-full flex items-center justify-center shadow-md transition-transform disabled:opacity-50",
              recorder.recording
                ? "bg-danger text-on-accent ring-4 ring-danger-soft animate-pulse"
                : "bg-danger text-on-accent hover:opacity-90"
            )}
          >
            {recorder.recording ? (
              <Square aria-hidden="true" className="h-6 w-6 fill-current" />
            ) : (
              <Mic aria-hidden="true" className="h-7 w-7" />
            )}
          </button>

          <p className="text-xs font-semibold text-ink-secondary tabular-nums">
            {recorder.recording
              ? `${formatDurationSec(recorder.elapsedMs)} / ${formatDurationSec(maxSeconds * 1000)}`
              : draft
                ? `Đã thu · ${formatDurationSec(draft.durationMs)}`
                : `Nhấn để thu (tối đa ${maxSeconds}s)`}
          </p>
        </div>

        {draft ? (
          <div className="space-y-3 pt-3 border-t border-border">
            <audio controls src={draft.previewUrl} className="w-full" />
            <div className="flex items-center justify-between gap-2">
              <TouchButton size="sm" variant="secondary" disabled={busy} onClick={clearDraft}>
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                <span>Thu lại</span>
              </TouchButton>
              <TouchButton size="sm" loading={busy} disabled={isOffline} onClick={() => void handleSave()}>
                <Check aria-hidden="true" className="h-4 w-4" />
                <span>Lưu</span>
              </TouchButton>
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2 text-xs font-semibold text-danger-ink">
            {errorMsg}
          </p>
        ) : null}
      </div>
    </SettingsSheet>
  );
}
