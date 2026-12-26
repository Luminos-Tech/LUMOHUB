import React, { useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import {
  LUMO_RADIUS,
  ScheduleCreateSchema,
  SchedulePatchSchema,
  formatLocalDateIso,
  weekdayBitForDateIso,
  type AudioCodec,
  type ScheduleRead,
  type ScheduleType,
  type VoiceRead,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ScheduleAudioSection } from "@/features/lich-nhac/ScheduleAudioSection";
import { ScheduleCategoryRow } from "@/features/lich-nhac/ScheduleCategoryRow";
import { ScheduleDateTimeField } from "@/features/lich-nhac/ScheduleDateTimeField";
import { ScheduleDeleteSection } from "@/features/lich-nhac/ScheduleDeleteSection";
import type { MobileScheduleVoiceDraft } from "@/features/lich-nhac/ScheduleVoiceRecorder";
import { ApiError, apiClient } from "@/lib/api-client";
import { buildMobileVoiceUploadFile, discardLocalVoiceFile } from "@/lib/voice-audio";

export interface ScheduleInitialDraft {
  scheduleType: ScheduleType;
  title: string;
  scheduledDate: string;
  timeOfDay: string;
  ttsText: string;
}

interface ScheduleFormModalProps {
  visible: boolean;
  householdId: number;
  timezone: string;
  codec?: AudioCodec;
  voices: VoiceRead[];
  editingSchedule: ScheduleRead | null;
  prefillDraft?: ScheduleInitialDraft | null;
  initialDateIso?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onVoicesChanged: () => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export function ScheduleFormModal({
  visible,
  householdId,
  timezone,
  codec = "pcm_24k",
  voices,
  editingSchedule,
  prefillDraft = null,
  initialDateIso,
  onClose,
  onSaved,
  onVoicesChanged,
  onDelete,
}: ScheduleFormModalProps) {
  const { colors } = useLumoTheme();
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const todayIso = formatLocalDateIso(new Date(), timezone);
  const fallbackDate = initialDateIso || todayIso;

  const [scheduleType, setScheduleType] = useState<ScheduleType>("medicine");
  const [title, setTitle] = useState("Nhắc ba mẹ uống thuốc");
  const [titleTouched, setTitleTouched] = useState(false);
  const [mode, setMode] = useState<"date" | "repeat">("date");
  const [scheduledDate, setScheduledDate] = useState(fallbackDate);
  const [timeOfDay, setTimeOfDay] = useState("08:00");
  const [daysMask, setDaysMask] = useState(127);
  const [audioSource, setAudioSource] = useState<"tts" | "voice">("tts");
  const [voiceMessageId, setVoiceMessageId] = useState<number | null>(null);
  const [voiceDraft, setVoiceDraft] = useState<MobileScheduleVoiceDraft | null>(null);
  const [ttsText, setTtsText] = useState("Ba mẹ ơi, đến giờ uống thuốc rồi ạ.");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setVoiceDraft((prev) => {
        if (prev?.uri) void discardLocalVoiceFile(prev.uri);
        return null;
      });
      return;
    }
    setErrorMsg(null);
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
        setVoiceMessageId(editingSchedule.voice_message_id);
        setTtsText("");
      } else {
        setAudioSource("tts");
        setVoiceMessageId(null);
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
      setVoiceMessageId(null);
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
      setVoiceMessageId(null);
      setTtsText("Ba mẹ ơi, đến giờ uống thuốc rồi ạ.");
    }
  }, [visible, editingSchedule, prefillDraft, fallbackDate]);

  const toggleDayBit = (bit: number) => {
    const next = (daysMask & bit) !== 0 ? daysMask & ~bit : daysMask | bit;
    if (next >= 1) setDaysMask(next);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    let chosenVoiceId: number | null = audioSource === "voice" && voiceMessageId !== null ? voiceMessageId : null;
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
        const file = buildMobileVoiceUploadFile(voiceDraft.uri, voiceDraft.slotKey);
        const vTitle = title.trim().slice(0, 100) || "Lời nhắc gia đình";
        const uploaded = await apiClient.uploadVoice(householdId, voiceDraft.slotKey, vTitle, file, codec);
        chosenVoiceId = uploaded.id;
        void discardLocalVoiceFile(voiceDraft.uri);
        setVoiceDraft(null);
        await onVoicesChanged();
      }
      if (editingSchedule) {
        const parsedPatch = SchedulePatchSchema.safeParse({
          title, time_of_day: timeOfDay, days_mask: effectiveMask, scheduled_date: effectiveDate,
          voice_message_id: chosenVoiceId, tts_text: chosenTts, is_enabled: editingSchedule.is_enabled,
        });
        if (!parsedPatch.success) {
          setErrorMsg(parsedPatch.error.issues[0]?.message ?? "Vui lòng kiểm tra thông tin.");
          setSubmitting(false);
          return;
        }
        await apiClient.patchSchedule(editingSchedule.id, parsedPatch.data);
      } else {
        const parsedCreate = ScheduleCreateSchema.safeParse({
          schedule_type: scheduleType, title, time_of_day: timeOfDay,
          days_mask: effectiveMask, scheduled_date: effectiveDate,
          voice_message_id: chosenVoiceId, tts_text: chosenTts, is_enabled: true,
        });
        if (!parsedCreate.success) {
          setErrorMsg(parsedCreate.error.issues[0]?.message ?? "Vui lòng kiểm tra thông tin.");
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

  const handleDeleteCurrent = async () => {
    if (!editingSchedule || !onDelete) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onDelete(editingSchedule.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa xóa được lịch nhắc.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SettingsSheetModal visible={visible} title={editingSchedule ? "Sửa lịch" : "Lịch mới"} onClose={onClose}>
      <TextInput
        value={title}
        onChangeText={(next) => {
          setTitle(next);
          setTitleTouched(true);
        }}
        maxLength={150}
        placeholder="Thêm tiêu đề"
        placeholderTextColor={colors.textMuted}
        style={{
          fontFamily: "BeVietnamPro_700Bold",
          fontSize: 18,
          color: colors.text,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      />

      <ScheduleDateTimeField
        mode={mode}
        onChangeMode={setMode}
        scheduledDate={scheduledDate}
        todayIso={todayIso}
        onChangeScheduledDate={setScheduledDate}
        timeOfDay={timeOfDay}
        onChangeTimeOfDay={setTimeOfDay}
        daysMask={daysMask}
        onToggleDayBit={toggleDayBit}
      />

      <ScheduleCategoryRow
        scheduleType={scheduleType}
        disabled={Boolean(editingSchedule)}
        onSelect={(val, defTitle) => {
          setScheduleType(val);
          if (!titleTouched || !title.trim()) setTitle(defTitle);
        }}
      />

      <View style={{ paddingVertical: 6 }}>
        <ScheduleAudioSection
          audioSource={audioSource}
          setAudioSource={setAudioSource}
          maxSeconds={maxSeconds}
          ttsText={ttsText}
          setTtsText={setTtsText}
          voices={voices}
          voiceMessageId={voiceMessageId}
          setVoiceMessageId={setVoiceMessageId}
          voiceDraft={voiceDraft}
          setVoiceDraft={setVoiceDraft}
          onRecorderError={setErrorMsg}
        />
      </View>

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={colors.dangerInk}>{errorMsg}</AppText>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: editingSchedule && onDelete ? "space-between" : "flex-end", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
        {editingSchedule && onDelete ? (
          <ScheduleDeleteSection disabled={submitting} onConfirmDelete={handleDeleteCurrent} />
        ) : null}
        <TouchButton size="sm" loading={submitting} onPress={() => void handleSave()}>
          Lưu
        </TouchButton>
      </View>
    </SettingsSheetModal>
  );
}
