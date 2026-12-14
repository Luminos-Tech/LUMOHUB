"use client";

import React, { useEffect, useRef } from "react";
import clsx from "clsx";
import { Check, Mic, RotateCcw, Square } from "lucide-react";
import {
  VOICE_SLOTS_ORDERED,
  type ScheduleType,
  type VoiceRead,
  type VoiceSlot,
} from "@lumohub/family-shared";
import { formatDurationSec } from "@/lib/format";
import { useVoiceRecorder } from "@/app/(family)/loi-nhan/_components/useVoiceRecorder";

export interface ScheduleVoiceDraft {
  blob: Blob;
  previewUrl: string;
  slotKey: VoiceSlot;
}

interface ScheduleVoicePickerProps {
  scheduleType: ScheduleType;
  voices: VoiceRead[];
  voiceId: number | "";
  draft: ScheduleVoiceDraft | null;
  onChangeVoiceId: (id: number) => void;
  onChangeDraft: (draft: ScheduleVoiceDraft | null) => void;
  onRecorderError: (msg: string) => void;
}

export function defaultSlotForScheduleType(
  scheduleType: ScheduleType,
  voices: VoiceRead[]
): VoiceSlot {
  if (scheduleType === "morning_greeting") return "greeting";
  if (scheduleType === "medicine") return "medicine";
  if (scheduleType === "checkin_prompt") return "checkin";
  if (scheduleType === "evening_care") return "health";
  const used = new Set(voices.map((v) => v.slot_key));
  const empty = VOICE_SLOTS_ORDERED.find((s) => !used.has(s.slot_key));
  return empty?.slot_key ?? "health";
}

export function ScheduleVoicePicker({
  scheduleType,
  voices,
  voiceId,
  draft,
  onChangeVoiceId,
  onChangeDraft,
  onRecorderError,
}: ScheduleVoicePickerProps) {
  const draftUrlRef = useRef<string | null>(null);
  const defaultSlot = defaultSlotForScheduleType(scheduleType, voices);
  const slotKey = draft?.slotKey ?? defaultSlot;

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
    maxSeconds: 30,
    onRecorded: async (blob) => {
      if (draftUrlRef.current) URL.revokeObjectURL(draftUrlRef.current);
      const previewUrl = URL.createObjectURL(blob);
      draftUrlRef.current = previewUrl;
      onChangeDraft({ blob, previewUrl, slotKey });
    },
    onError: onRecorderError,
  });

  const existingBySlot = new Set(voices.map((v) => v.slot_key));

  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-bg-muted/55 p-3 space-y-2.5">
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
                ? `Đang thu · ${formatDurationSec(recorder.elapsedMs)} / 00:30`
                : draft
                  ? "Đã thu xong · Sẵn sàng lưu"
                  : "Ghi âm giọng nhắc ba mẹ"}
            </p>
            <p className="text-[11px] text-ink-muted">
              {recorder.recording ? "Chạm để dừng" : "Chạm micro (tối đa 30 giây)"}
            </p>
          </div>

          {draft ? (
            <button
              type="button"
              onClick={clearDraft}
              className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:text-ink"
            >
              <RotateCcw aria-hidden="true" className="h-3 w-3" />
              <span>Thu lại</span>
            </button>
          ) : null}
        </div>

        {draft ? (
          <div className="space-y-2 pt-2 border-t border-border/70">
            <audio controls src={draft.previewUrl} className="w-full h-9" />
            <div className="space-y-1">
              <p className="text-[11px] font-semibold text-ink-muted">Gắn vào ô lời nhắn Hub:</p>
              <div className="flex flex-wrap gap-1.5">
                {VOICE_SLOTS_ORDERED.map((slot) => {
                  const active = draft.slotKey === slot.slot_key;
                  const occupied = existingBySlot.has(slot.slot_key);
                  return (
                    <button
                      key={slot.slot_key}
                      type="button"
                      onClick={() => onChangeDraft({ ...draft, slotKey: slot.slot_key })}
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
              {existingBySlot.has(draft.slotKey) ? (
                <p className="text-[10.5px] text-ink-muted">* Ghi đè bản thu hiện tại trong ô này trên Hub.</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {voices.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-ink-muted">Hoặc chọn bản thu trên Hub:</p>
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
