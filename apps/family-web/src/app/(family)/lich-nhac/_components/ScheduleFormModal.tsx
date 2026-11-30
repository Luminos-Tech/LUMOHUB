"use client";

import React, { useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";
import {
  ScheduleCreateSchema,
  SchedulePatchSchema,
  WEEKDAY_BITS,
  type ScheduleRead,
  type ScheduleType,
  type VoiceRead,
} from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { TouchButton } from "@/components/ui/TouchButton";

interface ScheduleFormModalProps {
  open: boolean;
  householdId: number;
  voices: VoiceRead[];
  editingSchedule?: ScheduleRead | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function ScheduleFormModal({
  open,
  householdId,
  voices,
  editingSchedule = null,
  onClose,
  onSaved,
}: ScheduleFormModalProps) {
  const [scheduleType, setScheduleType] = useState<ScheduleType>("medicine");
  const [title, setTitle] = useState("Nhắc ba mẹ uống thuốc");
  const [timeOfDay, setTimeOfDay] = useState("08:00");
  const [daysMask, setDaysMask] = useState(127);
  const [audioSource, setAudioSource] = useState<"tts" | "voice">("tts");
  const [voiceId, setVoiceId] = useState<number | "">("");
  const [ttsText, setTtsText] = useState("Ba mẹ nhớ uống thuốc đúng giờ nhé!");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setErrorMsg(null);
    if (editingSchedule) {
      setScheduleType(editingSchedule.schedule_type);
      setTitle(editingSchedule.title);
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
      setTimeOfDay("08:00");
      setDaysMask(127);
      setAudioSource("tts");
      setVoiceId("");
      setTtsText("Ba mẹ nhớ uống thuốc đúng giờ nhé!");
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, editingSchedule, onClose]);

  if (!open) return null;

  const toggleDay = (bit: number) => {
    const next = daysMask ^ bit;
    if (next > 0) setDaysMask(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const chosenVoiceId = audioSource === "voice" && typeof voiceId === "number" ? voiceId : null;
    const chosenTts = audioSource === "tts" ? ttsText.trim() || null : null;

    setSubmitting(true);
    try {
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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-modal-title"
      className="fixed inset-0 z-40 overflow-y-auto lumo-backdrop p-4 flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lumo-card w-full max-w-lg p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="schedule-modal-title" className="text-lg font-bold text-ink">
            {editingSchedule ? "Chỉnh sửa lịch nhắc" : "Thêm lịch nhắc trong ngày"}
          </h2>
          <button
            type="button"
            aria-label="Đóng biểu mẫu lịch nhắc"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-btn text-ink-secondary hover:bg-bg-muted"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="sch-type" className="block text-sm font-semibold text-ink">Nhóm nhắc</label>
              <select
                id="sch-type"
                disabled={Boolean(editingSchedule)}
                value={scheduleType}
                onChange={(e) => setScheduleType(e.target.value as ScheduleType)}
                className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base text-ink disabled:opacity-65"
              >
                <option value="morning_greeting">Lời chào buổi sáng</option>
                <option value="medicine">Uống thuốc</option>
                <option value="checkin_prompt">Nhắc điểm danh</option>
                <option value="evening_care">Lời hỏi thăm buổi tối</option>
                <option value="custom">Lịch nhắc riêng</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="sch-time" className="block text-sm font-semibold text-ink">Giờ phát (24h)</label>
              <input
                id="sch-time"
                type="time"
                required
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value)}
                className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base tabular-nums text-ink"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="sch-title" className="block text-sm font-semibold text-ink">Tên lịch nhắc</label>
            <input
              id="sch-title"
              type="text"
              required
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3.5 py-2 text-base text-ink"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-sm font-semibold text-ink">Lặp lại các ngày</span>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_BITS.map((d) => {
                const selected = (daysMask & d.bit) !== 0;
                return (
                  <button
                    key={d.label}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleDay(d.bit)}
                    className={
                      selected
                        ? "min-h-[44px] rounded-btn border border-accent bg-accent-soft text-sm font-bold text-accent-ink"
                        : "min-h-[44px] rounded-btn border border-border bg-surface text-sm font-semibold text-ink-muted"
                    }
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-semibold text-ink">Kiểu phát trên Hub</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAudioSource("tts")}
                className={`min-h-[44px] rounded-btn border px-3 text-sm font-semibold ${audioSource === "tts" ? "border-accent bg-accent-soft text-accent-ink" : "border-border bg-surface text-ink-secondary"}`}
              >
                Giọng đọc LUMO
              </button>
              <button
                type="button"
                disabled={voices.length === 0}
                onClick={() => {
                  setAudioSource("voice");
                  if (voiceId === "" && voices[0]) setVoiceId(voices[0].id);
                }}
                className={`min-h-[44px] rounded-btn border px-3 text-sm font-semibold disabled:opacity-50 ${audioSource === "voice" ? "border-accent bg-accent-soft text-accent-ink" : "border-border bg-surface text-ink-secondary"}`}
              >
                Giọng gia đình đã thu
              </button>
            </div>
            {audioSource === "tts" ? (
              <textarea id="sch-tts" aria-label="Câu nhắc phát lên Hub" rows={2} maxLength={300} value={ttsText} onChange={(e) => setTtsText(e.target.value)} className="w-full rounded-subcard border border-border bg-surface px-3.5 py-2 text-base text-ink" />
            ) : (
              <select id="sch-voice" aria-label="Chọn bản ghi âm" value={voiceId} onChange={(e) => setVoiceId(Number(e.target.value))} className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 text-base text-ink">
                {voices.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
              </select>
            )}
          </div>

          {errorMsg ? <p role="alert" className="text-sm font-medium text-danger-ink">{errorMsg}</p> : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {editingSchedule ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <TouchButton variant="danger" loading={submitting} onClick={() => void handleDelete()}>Xác nhận xóa</TouchButton>
                  <TouchButton variant="ghost" onClick={() => setConfirmDelete(false)}>Hủy</TouchButton>
                </div>
              ) : (
                <TouchButton variant="ghost" disabled={submitting} onClick={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden="true" className="h-4 w-4 text-danger-ink" />
                  <span className="text-danger-ink">Xóa lịch</span>
                </TouchButton>
              )
            ) : <span />}

            <TouchButton type="submit" size="md" loading={submitting}>{editingSchedule ? "Lưu thay đổi" : "Lưu lịch nhắc"}</TouchButton>
          </div>
        </form>
      </div>
    </div>
  );
}
