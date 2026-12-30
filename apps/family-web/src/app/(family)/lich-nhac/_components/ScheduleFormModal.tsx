"use client";

import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import {
  ScheduleCreateSchema,
  SchedulePatchSchema,
  formatLocalDateIso,
  weekdayBitForDateIso,
  type AudioCodec,
  type ScheduleRead,
  type ScheduleType,
  type VoiceRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { convertBlobToPcmWav } from "@/lib/audio-wav";
import { hapticFeedback } from "@/lib/haptics";
import { pushToast } from "@/stores/ui-store";
import { SettingsSheet } from "@/components/ui/SettingsSheet";
import { TouchButton } from "@/components/ui/TouchButton";
import { ScheduleCategoryAudioFields } from "@/app/(family)/lich-nhac/_components/ScheduleCategoryAudioFields";
import { ScheduleDateTimeField } from "@/app/(family)/lich-nhac/_components/ScheduleDateTimeField";
import type { ScheduleVoiceDraft } from "@/app/(family)/lich-nhac/_components/ScheduleVoicePicker";

export interface ScheduleInitialDraft {
  scheduleType: ScheduleType;
  title: string;
  scheduledDate: string;
  timeOfDay: string;
  ttsText: string;
}

interface ScheduleFormModalProps {
  open: boolean;
  householdId: number;
  timezone: string;
  codec?: AudioCodec;
  voices: VoiceRead[];
  editingSchedule?: ScheduleRead | null;
  prefillDraft?: ScheduleInitialDraft | null;
  initialDateIso?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onVoicesChanged: () => Promise<void>;
}

export function ScheduleFormModal({
  open,
  householdId,
  timezone,
  codec = "pcm_24k",
  voices,
  editingSchedule = null,
  prefillDraft = null,
  initialDateIso,
  onClose,
  onSaved,
  onVoicesChanged,
}: ScheduleFormModalProps) {
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const targetRate = codec === "pcm_16k" ? 16000 : 24000;
  const fallbackDate = initialDateIso || formatLocalDateIso(new Date(), timezone);

  const [scheduleType, setScheduleType] = useState<ScheduleType>("medicine");
  const [title, setTitle] = useState("Nhắc ba mẹ uống thuốc");
  const [titleTouched, setTitleTouched] = useState(false);
  const [mode, setMode] = useState<"date" | "repeat">("date");
  const [scheduledDate, setScheduledDate] = useState(fallbackDate);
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
      setMode(editingSchedule.scheduled_date ? "date" : "repeat");
      setScheduledDate(editingSchedule.scheduled_date ?? fallbackDate);
      if (editingSchedule.voice_message_id) {
        setAudioSource("voice");
        setVoiceId(editingSchedule.voice_message_id);
        setTtsText("");
      } else {
        setAudioSource("tts");
        setVoiceId("");
        setTtsText(editingSchedule.tts_text ?? "");
      }
    } else if (prefillDraft) {
      setScheduleType(prefillDraft.scheduleType);
      setTitle(prefillDraft.title);
      setTitleTouched(true);
      setMode("date");
      setScheduledDate(prefillDraft.scheduledDate);
      setTimeOfDay(prefillDraft.timeOfDay);
      setDaysMask(127);
      setAudioSource("tts");
      setVoiceId("");
      setTtsText(prefillDraft.ttsText);
    } else {
      setScheduleType("medicine");
      setTitle("Nhắc ba mẹ uống thuốc");
      setTitleTouched(false);
      setMode("date");
      setScheduledDate(fallbackDate);
      setTimeOfDay("08:00");
      setDaysMask(127);
      setAudioSource("tts");
      setVoiceId("");
      setTtsText("Ba mẹ nhớ uống thuốc đúng giờ nhé!");
    }
  }, [open, editingSchedule, prefillDraft, fallbackDate]);

  const toggleDayBit = (bit: number) => {
    const next = daysMask ^ bit;
    if (next > 0) setDaysMask(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (mode === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
      setErrorMsg("Vui lòng chọn ngày nhắc hợp lệ.");
      return;
    }
    let chosenVoiceId: number | null = audioSource === "voice" && typeof voiceId === "number" ? voiceId : null;
    if (audioSource === "voice" && !voiceDraft && chosenVoiceId === null) {
      setErrorMsg("Bấm nút micro để ghi âm hoặc chọn bản thu có sẵn.");
      return;
    }

    const chosenTts = audioSource === "tts" ? ttsText.trim() || null : null;
    const effectiveDate = mode === "date" ? scheduledDate : null;
    const effectiveMask = mode === "date" ? weekdayBitForDateIso(scheduledDate) : daysMask;

    setSubmitting(true);
    try {
      if (audioSource === "voice" && voiceDraft) {
        const wavBlob = await convertBlobToPcmWav(voiceDraft.blob, targetRate);
        const voiceTitle = title.trim().slice(0, 100) || "Lời nhắc gia đình";
        const uploaded = await apiClient.uploadVoice(
          householdId,
          voiceDraft.slotKey,
          voiceTitle,
          wavBlob,
          codec
        );
        chosenVoiceId = uploaded.id;
        await onVoicesChanged();
      }
      if (editingSchedule) {
        const parsedPatch = SchedulePatchSchema.safeParse({
          title, time_of_day: timeOfDay, days_mask: effectiveMask, scheduled_date: effectiveDate,
          voice_message_id: chosenVoiceId, tts_text: chosenTts, is_enabled: editingSchedule.is_enabled,
        });
        if (!parsedPatch.success) { setErrorMsg(parsedPatch.error.issues[0]?.message ?? "Thông tin lịch nhắc chưa hợp lệ."); return; }
        await apiClient.patchSchedule(editingSchedule.id, parsedPatch.data);
      } else {
        const parsedCreate = ScheduleCreateSchema.safeParse({
          schedule_type: scheduleType, title, time_of_day: timeOfDay, days_mask: effectiveMask, scheduled_date: effectiveDate,
          voice_message_id: chosenVoiceId, tts_text: chosenTts, is_enabled: true,
        });
        if (!parsedCreate.success) { setErrorMsg(parsedCreate.error.issues[0]?.message ?? "Thông tin lịch nhắc chưa hợp lệ."); return; }
        await apiClient.createSchedule(householdId, parsedCreate.data);
      }
      await onSaved();
      hapticFeedback.success();
      pushToast("Đã lưu lịch nhắc", "success");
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
      hapticFeedback.light();
      pushToast("Đã xóa lịch nhắc", "info");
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
          className="w-full text-lg font-bold bg-transparent border-0 border-b border-border rounded-none px-0 pb-2.5 text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-accent-bright focus-visible:outline-offset-2 focus:border-accent"
        />

        <div className="divide-y divide-border">
          <ScheduleDateTimeField
            mode={mode}
            onChangeMode={setMode}
            scheduledDate={scheduledDate}
            onChangeScheduledDate={setScheduledDate}
            timeOfDay={timeOfDay}
            onChangeTimeOfDay={setTimeOfDay}
            daysMask={daysMask}
            onToggleDayBit={toggleDayBit}
          />

          <ScheduleCategoryAudioFields
            scheduleType={scheduleType}
            editingLocked={Boolean(editingSchedule)}
            maxSeconds={maxSeconds}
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

          <TouchButton type="submit" size="sm" loading={submitting}>Lưu</TouchButton>
        </div>
      </form>
    </SettingsSheet>
  );
}
