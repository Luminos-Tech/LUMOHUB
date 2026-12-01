import React, { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import {
  LUMO_RADIUS,
  ScheduleCreateSchema,
  SchedulePatchSchema,
  WEEKDAY_BITS,
  type ScheduleRead,
  type ScheduleType,
  type VoiceRead,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ScheduleAudioSection } from "@/features/lich-nhac/ScheduleAudioSection";
import { ScheduleDeleteSection } from "@/features/lich-nhac/ScheduleDeleteSection";
import { ApiError, apiClient } from "@/lib/api-client";

interface ScheduleFormModalProps {
  visible: boolean;
  householdId: number;
  voices: VoiceRead[];
  editingSchedule: ScheduleRead | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

const TYPE_OPTIONS: { value: ScheduleType; label: string; defaultTitle: string }[] = [
  { value: "morning_greeting", label: "Chào buổi sáng", defaultTitle: "Chào buổi sáng ba mẹ" },
  { value: "medicine", label: "Nhắc uống thuốc", defaultTitle: "Nhắc ba mẹ uống thuốc" },
  { value: "checkin_prompt", label: "Nhắc điểm danh", defaultTitle: "Nhắc điểm danh hằng ngày" },
  { value: "evening_care", label: "Hỏi thăm tối", defaultTitle: "Lời hỏi thăm buổi tối" },
  { value: "custom", label: "Lịch nhắc khác", defaultTitle: "Lịch nhắc chăm sóc" },
];

export function ScheduleFormModal({
  visible,
  householdId,
  voices,
  editingSchedule,
  onClose,
  onSaved,
  onDelete,
}: ScheduleFormModalProps) {
  const { colors } = useLumoTheme();
  const [scheduleType, setScheduleType] = useState<ScheduleType>("medicine");
  const [title, setTitle] = useState("Nhắc ba mẹ uống thuốc");
  const [titleTouched, setTitleTouched] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState("08:00");
  const [daysMask, setDaysMask] = useState(127);
  const [audioSource, setAudioSource] = useState<"tts" | "voice">("tts");
  const [voiceMessageId, setVoiceMessageId] = useState<number | null>(null);
  const [ttsText, setTtsText] = useState("Ba mẹ ơi, đến giờ uống thuốc rồi ạ.");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErrorMsg(null);
    if (editingSchedule) {
      setScheduleType(editingSchedule.schedule_type);
      setTitle(editingSchedule.title);
      setTitleTouched(true);
      setTimeOfDay(editingSchedule.time_of_day);
      setDaysMask(editingSchedule.days_mask || 127);
      if (editingSchedule.voice_message_id) {
        setAudioSource("voice");
        setVoiceMessageId(editingSchedule.voice_message_id);
        setTtsText("");
      } else {
        setAudioSource("tts");
        setVoiceMessageId(null);
        setTtsText(editingSchedule.tts_text ?? "");
      }
    } else {
      setScheduleType("medicine");
      setTitle("Nhắc ba mẹ uống thuốc");
      setTitleTouched(false);
      setTimeOfDay("08:00");
      setDaysMask(127);
      setAudioSource("tts");
      setVoiceMessageId(null);
      setTtsText("Ba mẹ ơi, đến giờ uống thuốc rồi ạ.");
    }
  }, [visible, editingSchedule]);

  const toggleDayBit = (bit: number) => {
    const next = (daysMask & bit) !== 0 ? daysMask & ~bit : daysMask | bit;
    if (next >= 1) setDaysMask(next);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    const chosenVoiceId = audioSource === "voice" && voiceMessageId !== null ? voiceMessageId : null;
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
          setErrorMsg(parsedPatch.error.issues[0]?.message ?? "Vui lòng kiểm tra thông tin lịch nhắc.");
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
          setErrorMsg(parsedCreate.error.issues[0]?.message ?? "Vui lòng kiểm tra thông tin lịch nhắc.");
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
    <SettingsSheetModal
      visible={visible}
      title={editingSchedule ? "Chỉnh sửa lịch nhắc" : "Thêm lịch nhắc chăm sóc"}
      onClose={onClose}
    >
      <View style={{ gap: 8, opacity: editingSchedule ? 0.65 : 1 }}>
        <AppText variant="label">Nhóm lời nhắc</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {TYPE_OPTIONS.map((opt) => {
            const active = scheduleType === opt.value;
            return (
              <Pressable
                key={opt.value}
                disabled={Boolean(editingSchedule)}
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled: Boolean(editingSchedule) }}
                onPress={() => {
                  setScheduleType(opt.value);
                  if (!titleTouched || !title.trim()) {
                    setTitle(opt.defaultTitle);
                  }
                }}
                style={{
                  minHeight: 44,
                  borderRadius: LUMO_RADIUS.pill,
                  borderWidth: 1,
                  borderColor: active ? colors.accent : colors.border,
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                  paddingHorizontal: 14,
                  justifyContent: "center",
                }}
              >
                <AppText variant="caption" color={active ? colors.accentInk : colors.textSecondary}>
                  {opt.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <AppTextInput
        label="Tên hiển thị"
        value={title}
        onChangeText={(next) => {
          setTitle(next);
          setTitleTouched(true);
        }}
        maxLength={150}
      />

      <AppTextInput
        label="Giờ phát (HH:MM, định dạng 24 giờ)"
        numeric
        value={timeOfDay}
        onChangeText={setTimeOfDay}
        keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"}
        maxLength={5}
        placeholder="08:00"
      />

      <View style={{ gap: 8 }}>
        <AppText variant="label">Lặp lại các ngày</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {WEEKDAY_BITS.map((day) => {
            const active = (daysMask & day.bit) !== 0;
            return (
              <Pressable
                key={day.bit}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => toggleDayBit(day.bit)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  paddingHorizontal: 10,
                  borderRadius: LUMO_RADIUS.button,
                  borderWidth: 1,
                  borderColor: active ? colors.accent : colors.border,
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AppText variant="caption" color={active ? colors.accentInk : colors.textSecondary}>
                  {day.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScheduleAudioSection
        audioSource={audioSource}
        setAudioSource={setAudioSource}
        ttsText={ttsText}
        setTtsText={setTtsText}
        voices={voices}
        voiceMessageId={voiceMessageId}
        setVoiceMessageId={setVoiceMessageId}
      />

      {errorMsg ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 12 }}>
          <AppText variant="label" color={colors.dangerInk}>{errorMsg}</AppText>
        </View>
      ) : null}

      <TouchButton size="lg" fullWidth loading={submitting} onPress={() => void handleSave()}>
        {editingSchedule ? "Lưu thay đổi" : "Lưu lịch nhắc"}
      </TouchButton>

      {editingSchedule && onDelete ? (
        <ScheduleDeleteSection disabled={submitting} onConfirmDelete={handleDeleteCurrent} />
      ) : null}
    </SettingsSheetModal>
  );
}
