"use client";

import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Mic, RotateCcw, Send, Square, Volume2 } from "lucide-react";
import { QuickVoiceSummary, type AudioCodec, type VoiceRead, formatDurationSec } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { TouchButton } from "@/components/ui/TouchButton";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";

interface QuickSpeakVoiceTabProps {
  householdId: number;
  hubId: number | null;
  codec?: AudioCodec;
  voices: VoiceRead[];
  quickVoices: QuickVoiceSummary[];
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
  onError: (msg: string) => void;
  onVoicesChanged: () => Promise<void>;
  onSendVoiceId: (voiceId: number) => Promise<void>;
}

export function QuickSpeakVoiceTab({
  householdId,
  hubId,
  codec = "pcm_24k",
  voices,
  quickVoices,
  busy,
  onBusyChange,
  onError,
  onVoicesChanged,
  onSendVoiceId,
}: QuickSpeakVoiceTabProps) {
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const targetRate = codec === "pcm_16k" ? 16000 : 24000;
  const [draft, setDraft] = useState<{ blob: Blob; previewUrl: string } | null>(null);
  const draftUrlRef = useRef<string | null>(null);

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
    onRecorded: async (blob) => {
      if (draftUrlRef.current) URL.revokeObjectURL(draftUrlRef.current);
      const previewUrl = URL.createObjectURL(blob);
      draftUrlRef.current = previewUrl;
      setDraft({ blob, previewUrl });
    },
    onError,
  });

  const handleUploadAndSend = async () => {
    if (!draft || !hubId || !householdId) return;
    onBusyChange(true);
    try {
      const wavBlob = await convertBlobToPcmWav(draft.blob, targetRate);
      const uploaded = await apiClient.uploadVoice(
        householdId,
        "custom",
        "Lời nhắn nhanh",
        wavBlob,
        codec
      );
      clearDraft();
      await onVoicesChanged();
      await onSendVoiceId(uploaded.id);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Chưa gửi được bản ghi âm lên Hub.");
    } finally {
      onBusyChange(false);
    }
  };

  const savedItems = quickVoices.length > 0 ? quickVoices : voices;

  return (
    <div className="divide-y divide-border">
      <div className="pb-3.5 space-y-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={busy}
            aria-label={recorder.recording ? "Dừng ghi âm" : "Ghi âm nói qua Hub"}
            onClick={() => {
              if (recorder.recording) {
                recorder.stop();
              } else {
                clearDraft();
                void recorder.start();
              }
            }}
            className={clsx(
              "lumo-pressable h-11 w-11 rounded-full flex items-center justify-center shrink-0 transition-transform disabled:opacity-50",
              recorder.recording
                ? "bg-danger text-on-accent ring-4 ring-danger-soft animate-pulse"
                : "bg-danger text-on-accent hover:opacity-90"
            )}
          >
            {recorder.recording ? (
              <Square aria-hidden="true" className="h-4 w-4 fill-current" />
            ) : (
              <Mic aria-hidden="true" className="h-5 w-5" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-ink">
              {recorder.recording
                ? `Đang thu · ${formatDurationSec(recorder.elapsedMs)} / ${formatDurationSec(maxSeconds * 1000)}`
                : draft
                  ? "Đã thu xong"
                  : "Ghi âm nói qua Hub"}
            </p>
            <p className="text-xs text-ink-muted">
              {recorder.recording ? "Chạm để dừng" : `Chạm nút đỏ để thu trực tiếp (tối đa ${maxSeconds}s)`}
            </p>
          </div>
        </div>

        {draft ? (
          <div className="space-y-2.5 pt-2.5 border-t border-border">
            <audio controls src={draft.previewUrl} className="w-full h-9" />
            <div className="flex items-center justify-between gap-2">
              <TouchButton size="sm" variant="secondary" disabled={busy} onClick={clearDraft}>
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                <span>Thu lại</span>
              </TouchButton>
              <TouchButton size="sm" loading={busy} disabled={!hubId} onClick={() => void handleUploadAndSend()}>
                <Send aria-hidden="true" className="h-4 w-4" />
                <span>Phát ngay</span>
              </TouchButton>
            </div>
          </div>
        ) : null}
      </div>

      {savedItems.length > 0 ? (
        <div className="pt-3.5 space-y-2">
          <p className="text-xs font-semibold text-ink-muted">Bản thu đã lưu</p>
          <div className="flex flex-wrap gap-2">
            {savedItems.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={busy}
                onClick={() => void onSendVoiceId(v.id)}
                className="lumo-pressable min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-bg-muted px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-ink hover:bg-accent-soft hover:text-accent-ink transition-colors"
              >
                <Volume2 aria-hidden="true" className="h-3.5 w-3.5 text-accent-ink shrink-0" />
                <span className="truncate max-w-[200px]">{v.title}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
