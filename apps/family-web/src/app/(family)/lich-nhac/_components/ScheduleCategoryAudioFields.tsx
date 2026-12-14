"use client";

import React from "react";
import clsx from "clsx";
import { Mic, Tag, Volume2 } from "lucide-react";
import type { ScheduleType, VoiceRead } from "@lumohub/family-shared";

export const SCHEDULE_TYPE_OPTIONS: readonly {
  value: ScheduleType;
  label: string;
  dotCls: string;
  defaultTitle: string;
}[] = [
  { value: "morning_greeting", label: "Chào sáng", dotCls: "bg-warm", defaultTitle: "Chào buổi sáng ba mẹ" },
  { value: "medicine", label: "Thuốc", dotCls: "bg-danger", defaultTitle: "Nhắc ba mẹ uống thuốc" },
  { value: "checkin_prompt", label: "Điểm danh", dotCls: "bg-safe", defaultTitle: "Nhắc điểm danh hằng ngày" },
  { value: "evening_care", label: "Buổi tối", dotCls: "bg-plum", defaultTitle: "Lời hỏi thăm buổi tối" },
  { value: "custom", label: "Khác", dotCls: "bg-accent", defaultTitle: "Lịch nhắc chăm sóc" },
];

interface ScheduleCategoryAudioFieldsProps {
  scheduleType: ScheduleType;
  editingLocked: boolean;
  onSelectType: (value: ScheduleType, defaultTitle: string) => void;
  audioSource: "tts" | "voice";
  onChangeAudioSource: (source: "tts" | "voice") => void;
  voices: VoiceRead[];
  voiceId: number | "";
  onChangeVoiceId: (id: number) => void;
  ttsText: string;
  onChangeTtsText: (text: string) => void;
}

export function ScheduleCategoryAudioFields({
  scheduleType,
  editingLocked,
  onSelectType,
  audioSource,
  onChangeAudioSource,
  voices,
  voiceId,
  onChangeVoiceId,
  ttsText,
  onChangeTtsText,
}: ScheduleCategoryAudioFieldsProps) {
  return (
    <>
      <div className="py-3 flex items-start gap-3">
        <Tag aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0 mt-2" />
        <div className={clsx("flex-1 min-w-0 flex flex-wrap gap-1.5", editingLocked && "opacity-65")}>
          {SCHEDULE_TYPE_OPTIONS.map((opt) => {
            const active = scheduleType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={editingLocked}
                onClick={() => onSelectType(opt.value, opt.defaultTitle)}
                className={clsx(
                  "lumo-pressable min-h-[32px] inline-flex items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors",
                  active ? "bg-accent-soft text-accent-ink" : "bg-bg-muted text-ink-secondary hover:text-ink"
                )}
              >
                <span aria-hidden="true" className={clsx("h-2 w-2 rounded-full shrink-0", opt.dotCls)} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="py-3 flex items-start gap-3">
        {audioSource === "voice" ? (
          <Mic aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0 mt-2" />
        ) : (
          <Volume2 aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0 mt-2" />
        )}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="inline-flex rounded-full bg-bg-muted p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => onChangeAudioSource("tts")}
              className={clsx(
                "min-h-[32px] rounded-full px-3 text-xs font-semibold transition-colors",
                audioSource === "tts" ? "bg-surface text-ink shadow-sm" : "text-ink-secondary"
              )}
            >
              Giọng LUMO
            </button>
            <button
              type="button"
              disabled={voices.length === 0}
              onClick={() => onChangeAudioSource("voice")}
              className={clsx(
                "min-h-[32px] rounded-full px-3 text-xs font-semibold transition-colors disabled:opacity-45",
                audioSource === "voice" ? "bg-surface text-ink shadow-sm" : "text-ink-secondary"
              )}
            >
              Bản thu
            </button>
          </div>

          {audioSource === "tts" ? (
            <textarea
              id="sch-tts"
              aria-label="Nội dung LUMO sẽ đọc"
              placeholder="Nội dung LUMO sẽ đọc..."
              rows={2}
              maxLength={300}
              value={ttsText}
              onChange={(e) => onChangeTtsText(e.target.value)}
              className="w-full rounded-subcard border border-border bg-surface px-3 py-2 text-sm text-ink"
            />
          ) : (
            <select
              id="sch-voice"
              aria-label="Chọn bản thu"
              value={voiceId}
              onChange={(e) => onChangeVoiceId(Number(e.target.value))}
              className="w-full min-h-[40px] rounded-subcard border border-border bg-surface px-3 text-sm text-ink"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>{v.title}</option>
              ))}
            </select>
          )}
        </div>
      </div>
    </>
  );
}
