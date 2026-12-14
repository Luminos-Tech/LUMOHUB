"use client";

import React, { useEffect, useState } from "react";
import clsx from "clsx";
import { Clock, Trash2 } from "lucide-react";
import {
  ScheduleCreateSchema,
  SchedulePatchSchema,
  WEEKDAY_BITS,
  type ScheduleRead,
  type ScheduleType,
  type VoiceRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { formatDaysMaskVi } from "@/lib/format";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { TouchButton } from "@/components/ui/TouchButton";
import { ScheduleCategoryAudioFields } from "@/app/(family)/lich-nhac/_components/ScheduleCategoryAudioFields";
import type { ScheduleVoiceDraft } from "@/app/(family)/lich-nhac/_components/ScheduleVoicePicker";

interface ScheduleFormModalProps {
  open: boolean;
  householdId: number;
  voices: VoiceRead[];
  editingSchedule?: ScheduleRead | null;
  initialTime?: string;
  initialDaysMask?: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onVoicesChanged: () => Promise<void>;
}

export function ScheduleFormModal({
  open,
  householdId,
  voices,
  editingSchedule = null,
  initialTime,
  initialDaysMask,
  onClose,
  onSaved,
  onVoicesChanged,
}: ScheduleFormModalProps) {
  const [scheduleType, setScheduleType] = useState<ScheduleType>("medicine");
  const [title, setTitle] = useState("Nhắc ba mẹ uống thuốc");
  const [titleTouched, setTitleTouched] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState("08:00");
  const [daysMask, setDaysMask] = useState(127);
  const [audioSource, setAudioSource] = useState<"tts" | "voice">("tts");
  const [voiceId, setVoiceId] = useState<number | "">("");
  const [voiceDraft, setVoiceDraft] = useState<ScheduleVoiceDraft | null>(null);
  const [ttsText, setTtsText] = useState("Ba mẹ nhớ uống thuốc đúng giờ nhé!");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setVoiceDraft(null);
      return;
    }
    setConfirmDelete(false);
    setErrorMsg(null);
    setVoiceDraft(null);
    if (editingSchedule) {
      setScheduleType(editingSchedule.schedule_type);
      setTitle(editingSchedule.title);
      setTitleTouched(true);
      setTimeOfDay(editingSchedule.time_of_day);
      setDaysMask(editingSchedule.days_mask || 127);
      if (editingSchedule.voice_message_id) {
        setAudioSource("voice");
        setVoiceId(editingSchedule.voice_message_id);
        setTtsText("");
      } else {
        setAudioSource("tts");
        setVoiceId("");
        setTtsText(editingSchedule.tts_text ?? "");
      }
    } else {
      setScheduleType("medicine");
      setTitle("Nhắc ba mẹ uống thuốc");
      setTitleTouched(false);
      setTimeOfDay(initialTime ?? "08:00");
      setDaysMask(initialDaysMask ?? 127);
      setAudioSource("tts");
      setVoiceId("");
      setTtsText("Ba mẹ nhớ uống thuốc đúng giờ nhé!");
    }
  }, [open, editingSchedule, initialTime, initialDaysMask]);

  const toggleDay = (bit: number) => {
    const next = daysMask ^ bit;
    if (next > 0) setDaysMask(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    let chosenVoiceId: number | null = audioSource === "voice" && typeof voiceId === "number" ? voiceId : null;
    if (audioSource === "voice" && !voiceDraft && chosenVoiceId === null) {
      setErrorMsg("Bấm nút micro để ghi âm hoặc chọn bản thu có sẵn.");
      return;
    }

    const chosenTts = audioSource === "tts" ? ttsText.trim() || null : null;

    setSubmitting(true);
    try {
      if (audioSource === "voice" && voiceDraft) {
        const wavBlob = await convertBlobToPcmWav(voiceDraft.blob, 24000);
        const voiceTitle = title.trim().slice(0, 100) || "Lời nhắc gia đình";
        const uploaded = await apiClient.uploadVoice(
          householdId,
          voiceDraft.slotKey,
          voiceTitle,
          wavBlob,
          "pcm_24k"
        );
        chosenVoiceId = uploaded.id;
        await onVoicesChanged();
      }
      if (editingSchedule) {
        const parsedPatch = SchedulePatchSchema.safeParse({
          title,
          time_of_day: timeOfDay,
          days_mask: daysMask,
          voice_message_id: chosenVoiceId,
          tts_text: chosenTts,
          is_enabled: editingSchedule.is_enabled,
        });
        if (!parsedPatch.success) {
          setErrorMsg(parsedPatch.error.issues[0]?.message ?? "Thông tin lịch nhắc chưa hợp lệ.");
          setSubmitting(false);
          return;
        }
        await apiClient.patchSchedule(editingSchedule.id, parsedPatch.data);
      } else {
        const parsedCreate = ScheduleCreateSchema.safeParse({
          schedule_type: scheduleType,
          title,
          time_of_day: timeOfDay,
          days_mask: daysMask,
          voice_message_id: chosenVoiceId,
          tts_text: chosenTts,
          is_enabled: true,
        });
        if (!parsedCreate.success) {
          setErrorMsg(parsedCreate.error.issues[0]?.message ?? "Thông tin lịch nhắc chưa hợp lệ.");
          setSubmitting(false);
          return;
        }
        await apiClient.createSchedule(householdId, parsedCreate.data);
      }
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa lưu được lịch nhắc.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingSchedule) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiClient.deleteSchedule(editingSchedule.id);
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa xóa được lịch nhắc.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SettingsSheet open={open} title={editingSchedule ? "Sửa lịch" : "Lịch mới"} onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <input
          id="sch-title"
          type="text"
          required
          aria-label="Tiêu đề lịch nhắc"
          placeholder="Thêm tiêu đề"
          maxLength={150}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleTouched(true);
          }}
          className="w-full text-lg font-bold bg-transparent border-0 border-b border-border rounded-none px-0 pb-2.5 text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
        />

        <div className="divide-y divide-border">
          <div className="py-3 flex items-start gap-3">
            <Clock aria-hidden="true" className="h-4 w-4 text-ink-muted shrink-0 mt-2.5" />
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  id="sch-time"
                  type="time"
                  required
                  aria-label="Giờ phát"
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                  className="min-h-[38px] rounded-btn border border-border bg-surface px-3 text-base font-bold tabular-nums text-ink"
                />
                <span className="text-xs font-semibold text-ink-secondary">{formatDaysMaskVi(daysMask)}</span>
              </div>

              <div className="flex items-center justify-between gap-1">
                {WEEKDAY_BITS.map((d) => {
                  const selected = (daysMask & d.bit) !== 0;
                  return (
                    <button
                      key={d.label}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleDay(d.bit)}
                      className={clsx(
                        "lumo-pressable h-9 w-9 rounded-full text-xs font-bold transition-colors",
                        selected ? "bg-accent text-on-accent" : "bg-bg-muted text-ink-muted hover:text-ink"
                      )}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <ScheduleCategoryAudioFields
            scheduleType={scheduleType}
            editingLocked={Boolean(editingSchedule)}
            onSelectType={(value, defaultTitle) => {
              setScheduleType(value);
              if (!titleTouched || !title.trim()) setTitle(defaultTitle);
            }}
            audioSource={audioSource}
            onChangeAudioSource={(next) => {
              setAudioSource(next);
              if (next === "voice" && voiceId === "" && voices[0]) setVoiceId(voices[0].id);
            }}
            voices={voices}
            voiceId={voiceId}
            voiceDraft={voiceDraft}
            onChangeVoiceId={setVoiceId}
            onChangeVoiceDraft={setVoiceDraft}
            onRecorderError={setErrorMsg}
            ttsText={ttsText}
            onChangeTtsText={setTtsText}
          />
        </div>

        {errorMsg ? <p role="alert" className="text-xs font-semibold text-danger-ink">{errorMsg}</p> : null}

        <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
          {editingSchedule ? (
            confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <TouchButton size="sm" variant="danger" loading={submitting} onClick={() => void handleDelete()}>Xóa</TouchButton>
                <TouchButton size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Hủy</TouchButton>
              </div>
            ) : (
              <TouchButton size="sm" variant="ghost" disabled={submitting} onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden="true" className="h-4 w-4 text-danger-ink" />
                <span className="text-danger-ink">Xóa</span>
              </TouchButton>
            )
          ) : <span />}

          <TouchButton type="submit" size="md" loading={submitting}>Lưu</TouchButton>
        </div>
      </form>
    </SettingsSheet>
  );
}
