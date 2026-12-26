"use client";

import React, { useEffect, useRef } from "react";
import clsx from "clsx";
import { Check, Mic, RotateCcw, Square } from "lucide-react";
import type { VoiceRead, VoiceUploadSlot } from "@lumohub/family-shared";
import { formatDurationSec } from "@lumohub/family-shared";
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder";

export interface ScheduleVoiceDraft {
  blob: Blob;
  previewUrl: string;
  slotKey: VoiceUploadSlot;
}

interface ScheduleVoicePickerProps {
  maxSeconds?: number;
  voices: VoiceRead[];
  voiceId: number | "";
  draft: ScheduleVoiceDraft | null;
  onChangeVoiceId: (id: number) => void;
  onChangeDraft: (draft: ScheduleVoiceDraft | null) => void;
  onRecorderError: (msg: string) => void;
}

export function ScheduleVoicePicker({
  maxSeconds = 30,
  voices,
  voiceId,
  draft,
  onChangeVoiceId,
  onChangeDraft,
  onRecorderError,
}: ScheduleVoicePickerProps) {
  const draftUrlRef = useRef<string | null>(null);

  const clearDraft = () => {
    if (draftUrlRef.current) {
      URL.revokeObjectURL(draftUrlRef.current);
      draftUrlRef.current = null;
    }
    onChangeDraft(null);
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
      onChangeDraft({ blob, previewUrl, slotKey: "custom" });
    },
    onError: onRecorderError,
  });

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={recorder.recording ? "Dừng ghi âm lời nhắc" : "Ghi âm lời nhắc"}
          onClick={() => {
            if (recorder.recording) {
              recorder.stop();
            } else {
              clearDraft();
              void recorder.start();
            }
          }}
          className={clsx(
            "lumo-pressable h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition-transform",
            recorder.recording
              ? "bg-danger text-on-accent ring-4 ring-danger-soft animate-pulse"
              : "bg-danger text-on-accent hover:opacity-90"
          )}
        >
          {recorder.recording ? (
            <Square aria-hidden="true" className="h-4 w-4 fill-current" />
          ) : (
            <Mic aria-hidden="true" className="h-4 w-4" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-ink">
            {recorder.recording
              ? `Đang thu · ${formatDurationSec(recorder.elapsedMs)} / ${formatDurationSec(maxSeconds * 1000)}`
              : draft
                ? "Đã thu xong · Lưu kèm lịch nhắc"
                : "Ghi âm giọng nhắc ba mẹ"}
          </p>
          <p className="text-[11px] text-ink-muted">
            {recorder.recording ? "Chạm để dừng" : `Chạm micro (tối đa ${maxSeconds} giây)`}
          </p>
        </div>

        {draft ? (
          <button
            type="button"
            onClick={clearDraft}
            className="inline-flex items-center gap-1 rounded-full bg-bg-muted px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:text-ink"
          >
            <RotateCcw aria-hidden="true" className="h-3 w-3" />
            <span>Thu lại</span>
          </button>
        ) : null}
      </div>

      {draft ? <audio controls src={draft.previewUrl} className="w-full h-9" /> : null}

      {voices.length > 0 ? (
        <div className="space-y-1.5 pt-2 border-t border-border">
          <p className="text-[11px] font-semibold text-ink-muted">Hoặc chọn bản thu đã có:</p>
          <div className="flex flex-wrap gap-1.5">
            {voices.map((v) => {
              const selected = !draft && voiceId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    clearDraft();
                    onChangeVoiceId(v.id);
                  }}
                  className={clsx(
                    "min-h-[32px] inline-flex items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors",
                    selected ? "bg-accent-soft text-accent-ink" : "bg-bg-muted text-ink-secondary hover:text-ink"
                  )}
                >
                  {selected ? <Check aria-hidden="true" className="h-3 w-3 shrink-0" /> : null}
                  <span className="truncate max-w-[160px]">{v.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
