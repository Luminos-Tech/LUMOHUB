"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Mic, RotateCcw, Send, Square, Volume2 } from "lucide-react";
import {
  VOICE_SLOTS_ORDERED,
  type QuickVoiceSummary,
  type VoiceRead,
  type VoiceSlot,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { formatDurationSec } from "@/lib/format";
import { TouchButton } from "@/components/ui/TouchButton";
import { useVoiceRecorder } from "@/app/(family)/loi-nhan/_components/useVoiceRecorder";

interface QuickSpeakVoiceTabProps {
  householdId: number;
  hubId: number | null;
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
  voices,
  quickVoices,
  busy,
  onBusyChange,
  onError,
  onVoicesChanged,
  onSendVoiceId,
}: QuickSpeakVoiceTabProps) {
  const usedSlots = useMemo(() => new Set(voices.map((v) => v.slot_key)), [voices]);
  const defaultSlot = useMemo(
    () => VOICE_SLOTS_ORDERED.find((s) => !usedSlots.has(s.slot_key))?.slot_key ?? "health",
    [usedSlots]
  );

  const [slotKey, setSlotKey] = useState<VoiceSlot>(defaultSlot);
  const [draft, setDraft] = useState<{ blob: Blob; previewUrl: string } | null>(null);
  const draftUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setSlotKey(defaultSlot);
  }, [defaultSlot]);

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
    maxSeconds: 30,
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
      const wavBlob = await convertBlobToPcmWav(draft.blob, 24000);
      const slotMeta = VOICE_SLOTS_ORDERED.find((s) => s.slot_key === slotKey);
      const title = slotMeta ? `${slotMeta.order}. ${slotMeta.label}` : "Lời nhắn nhanh";
      const uploaded = await apiClient.uploadVoice(householdId, slotKey, title, wavBlob, "pcm_24k");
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
    <div className="space-y-3.5">
      <div className="rounded-2xl bg-bg-muted/55 p-3.5 space-y-3">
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
                ? `Đang thu · ${formatDurationSec(recorder.elapsedMs)} / 00:30`
                : draft
                  ? "Đã thu xong"
                  : "Ghi âm nói qua Hub"}
            </p>
            <p className="text-xs text-ink-muted">
              {recorder.recording ? "Chạm để dừng" : "Chạm nút đỏ để thu trực tiếp (tối đa 30s)"}
            </p>
          </div>
        </div>

        {draft ? (
          <div className="space-y-2.5 pt-2.5 border-t border-border/70">
            <audio controls src={draft.previewUrl} className="w-full h-9" />
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-ink-muted">Ô lời nhắn trên Hub:</p>
              <div className="flex flex-wrap gap-1.5">
                {VOICE_SLOTS_ORDERED.map((slot) => {
                  const active = slotKey === slot.slot_key;
                  const occupied = usedSlots.has(slot.slot_key);
                  return (
                    <button
                      key={slot.slot_key}
                      type="button"
                      onClick={() => setSlotKey(slot.slot_key)}
                      className={clsx(
                        "min-h-[28px] rounded-full px-2.5 text-[11px] font-semibold transition-colors",
                        active ? "bg-accent text-on-accent" : "bg-surface text-ink-secondary hover:text-ink"
                      )}
                    >
                      {slot.order}. {slot.label}{occupied ? " *" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <TouchButton variant="secondary" disabled={busy} onClick={clearDraft}>
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                <span>Thu lại</span>
              </TouchButton>
              <TouchButton className="flex-1" loading={busy} disabled={!hubId} onClick={() => void handleUploadAndSend()}>
                <Send aria-hidden="true" className="h-4 w-4" />
                <span>Phát ngay</span>
              </TouchButton>
            </div>
          </div>
        ) : null}
      </div>

      {savedItems.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink-muted">Bản thu đã lưu</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {savedItems.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={busy}
                onClick={() => void onSendVoiceId(v.id)}
                className="lumo-pressable min-h-[42px] inline-flex items-center justify-start gap-2 rounded-xl border border-border bg-bg-muted/50 px-3 py-2 text-xs sm:text-sm font-semibold text-ink hover:border-border-strong"
              >
                <Volume2 aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0" />
                <span className="truncate">{v.title}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
