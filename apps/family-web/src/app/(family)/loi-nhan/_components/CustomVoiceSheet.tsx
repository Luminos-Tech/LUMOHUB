"use client";

import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Mic, RotateCcw, Square } from "lucide-react";
import {
  VOICE_SLOTS_ORDERED,
  type AudioCodec,
  type VoiceSlot,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { saveCustomVoiceMemo } from "@/lib/custom-voice-store";
import { formatDurationSec } from "@/lib/format";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { TouchButton } from "@/components/ui/TouchButton";
import { useVoiceRecorder } from "@/app/(family)/loi-nhan/_components/useVoiceRecorder";

interface CustomVoiceSheetProps {
  open: boolean;
  householdId: number;
  codec: AudioCodec;
  isOffline: boolean;
  onClose: () => void;
  onLocalSaved: () => Promise<void>;
  onHubSynced: () => Promise<void>;
}

export function CustomVoiceSheet({
  open,
  householdId,
  codec,
  isOffline,
  onClose,
  onLocalSaved,
  onHubSynced,
}: CustomVoiceSheetProps) {
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const targetRate = codec === "pcm_16k" ? 16000 : 24000;

  const [title, setTitle] = useState("Lời nhắn thêm");
  const [targetSlot, setTargetSlot] = useState<"local" | VoiceSlot>("local");
  const [draft, setDraft] = useState<{ blob: Blob; previewUrl: string; durationMs: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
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
      setFeedback(null);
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
      setFeedback({ type: "err", msg });
    },
  });

  const handleClose = () => {
    recorder.cancel();
    clearDraft();
    setTitle("Lời nhắn thêm");
    setTargetSlot("local");
    setFeedback(null);
    onClose();
  };

  const handleSave = async () => {
    if (!draft) return;
    setBusy(true);
    setFeedback(null);
    try {
      const cleanTitle = title.trim() || "Lời nhắn thêm";
      if (targetSlot === "local") {
        await saveCustomVoiceMemo({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          householdId,
          title: cleanTitle,
          durationMs: draft.durationMs,
          createdAt: new Date().toISOString(),
          blob: draft.blob,
        });
        await onLocalSaved();
      } else {
        if (isOffline) {
          setFeedback({ type: "err", msg: "Cần kết nối mạng để gửi lên Hub." });
          setBusy(false);
          return;
        }
        const wavBlob = await convertBlobToPcmWav(draft.blob, targetRate);
        await apiClient.uploadVoice(householdId, targetSlot, cleanTitle, wavBlob, codec);
        await onHubSynced();
      }
      handleClose();
    } catch (err) {
      setFeedback({
        type: "err",
        msg: err instanceof ApiError ? err.message : "Chưa lưu được bản thu.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSheet open={open} title="Ghi âm thêm" onClose={handleClose}>
      <div className="space-y-4">
        <input
          type="text"
          aria-label="Tên lời nhắn"
          maxLength={80}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tên lời nhắn..."
          className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3.5 text-sm font-semibold text-ink"
        />

        <div className="py-3 flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={busy}
            aria-label={recorder.recording ? "Dừng ghi âm" : "Bắt đầu ghi âm"}
            onClick={() => {
              if (recorder.recording) {
                recorder.stop();
              } else {
                setFeedback(null);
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
                : `Nhấn để ghi âm (tối đa ${maxSeconds}s)`}
          </p>
        </div>

        {draft ? (
          <div className="space-y-3 pt-2 border-t border-border">
            <audio controls src={draft.previewUrl} className="w-full" />

            <div className="space-y-1.5">
              <label htmlFor="custom-voice-target" className="block text-xs font-semibold text-ink-muted">
                Nơi lưu
              </label>
              <select
                id="custom-voice-target"
                value={targetSlot}
                onChange={(e) => setTargetSlot(e.target.value as "local" | VoiceSlot)}
                className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3 text-sm font-semibold text-ink"
              >
                <option value="local">Lưu trên máy (ngoài 4 ô Hub)</option>
                {VOICE_SLOTS_ORDERED.map((s) => (
                  <option key={s.slot_key} value={s.slot_key}>
                    Gắn vào Hub · {s.order}. {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <TouchButton variant="secondary" disabled={busy} onClick={clearDraft}>
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                <span>Thu lại</span>
              </TouchButton>
              <TouchButton className="flex-1" loading={busy} onClick={() => void handleSave()}>
                <Check aria-hidden="true" className="h-4 w-4" />
                <span>Lưu</span>
              </TouchButton>
            </div>
          </div>
        ) : (
          <p className="text-xs text-ink-muted text-center">
            Lưu trên máy hoặc chọn gắn vào 1 trong 4 ô Hub.
          </p>
        )}

        {feedback ? (
          <p role="status" className="rounded-subcard bg-danger-soft px-3.5 py-2 text-xs font-semibold text-danger-ink">
            {feedback.msg}
          </p>
        ) : null}
      </div>
    </SettingsSheet>
  );
}
