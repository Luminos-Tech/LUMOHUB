import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import {
  LUMO_COLORS,
  LUMO_RADIUS,
  ScheduleCreateSchema,
  WEEKDAY_BITS,
  type ScheduleRead,
  type ScheduleType,
  type VoiceRead,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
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

const TYPE_OPTIONS: { value: ScheduleType; label: string }[] = [
  { value: "morning_greeting", label: "Lời chào buổi sáng" },
  { value: "medicine", label: "Nhắc uống thuốc" },
  { value: "checkin_prompt", label: "Nhắc điểm danh" },
  { value: "evening_care", label: "Lời hỏi thăm" },
  { value: "custom", label: "Lịch nhắc khác" },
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
  const [scheduleType, setScheduleType] = useState<ScheduleType>("medicine");
  const [title, setTitle] = useState("Nhắc uống thuốc");
  const [timeOfDay, setTimeOfDay] = useState("08:00");
  const [daysMask, setDaysMask] = useState(127);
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
      setTimeOfDay(editingSchedule.time_of_day);
      setDaysMask(editingSchedule.days_mask);
      setVoiceMessageId(editingSchedule.voice_message_id ?? null);
      setTtsText(editingSchedule.tts_text ?? "");
    } else {
      setScheduleType("medicine");
      setTitle("Nhắc uống thuốc");
      setTimeOfDay("08:00");
      setDaysMask(127);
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
    const parsed = ScheduleCreateSchema.safeParse({
      schedule_type: scheduleType,
      title,
      time_of_day: timeOfDay,
      days_mask: daysMask,
      voice_message_id: voiceMessageId,
      tts_text: voiceMessageId === null ? ttsText.trim() || null : null,
      is_enabled: editingSchedule ? editingSchedule.is_enabled : true,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Vui lòng kiểm tra thông tin lịch nhắc.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingSchedule) {
        await apiClient.patchSchedule(editingSchedule.id, {
          title: parsed.data.title,
          time_of_day: parsed.data.time_of_day,
          days_mask: parsed.data.days_mask,
          voice_message_id: parsed.data.voice_message_id ?? null,
          tts_text: parsed.data.tts_text ?? null,
        });
      } else {
        await apiClient.createSchedule(householdId, parsed.data);
      }
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa lưu được lịch nhắc mới.");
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
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: LUMO_COLORS.bg }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <AppText variant="h1">{editingSchedule ? "Sửa lịch nhắc" : "Thêm lịch nhắc chăm sóc"}</AppText>
            <TouchButton
              variant="ghost"
              accessibilityLabel="Đóng biểu mẫu lịch nhắc"
              icon={<X size={20} color={LUMO_COLORS.text} />}
              onPress={onClose}
            >
              Đóng
            </TouchButton>
          </View>

          {!editingSchedule ? (
            <View style={{ gap: 8 }}>
              <AppText variant="label">Nhóm lời nhắc</AppText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {TYPE_OPTIONS.map((opt) => {
                  const active = scheduleType === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      accessibilityRole="button"
                      onPress={() => {
                        setScheduleType(opt.value);
                        setTitle(opt.label);
                      }}
                      style={{
                        minHeight: 44,
                        borderRadius: LUMO_RADIUS.pill,
                        borderWidth: 1,
                        borderColor: active ? LUMO_COLORS.accent : LUMO_COLORS.border,
                        backgroundColor: active ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
                        paddingHorizontal: 14,
                        justifyContent: "center",
                      }}
                    >
                      <AppText variant="caption" color={active ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                        {opt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <AppTextInput label="Tên hiển thị" value={title} onChangeText={setTitle} maxLength={150} />
          <AppTextInput label="Giờ phát (HH:MM, 24 giờ)" numeric value={timeOfDay} onChangeText={setTimeOfDay} keyboardType="numbers-and-punctuation" maxLength={5} placeholder="08:00" />

          <View style={{ gap: 8 }}>
            <AppText variant="label">Các ngày trong tuần</AppText>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {WEEKDAY_BITS.map((day) => {
                const active = (daysMask & day.bit) !== 0;
                return (
                  <Pressable
                    key={day.bit}
                    accessibilityRole="button"
                    onPress={() => toggleDayBit(day.bit)}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      borderRadius: LUMO_RADIUS.button,
                      borderWidth: 1,
                      borderColor: active ? LUMO_COLORS.accent : LUMO_COLORS.border,
                      backgroundColor: active ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <AppText variant="caption" color={active ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                      {day.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="label">Âm thanh phát trên loa Hub</AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setVoiceMessageId(null)}
                style={{
                  minHeight: 44,
                  borderRadius: LUMO_RADIUS.pill,
                  borderWidth: 1,
                  borderColor: voiceMessageId === null ? LUMO_COLORS.accent : LUMO_COLORS.border,
                  backgroundColor: voiceMessageId === null ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
                  paddingHorizontal: 14,
                  justifyContent: "center",
                }}
              >
                <AppText variant="caption" color={voiceMessageId === null ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                  Giọng đọc LUMO
                </AppText>
              </Pressable>
              {voices.map((v) => {
                const selected = voiceMessageId === v.id;
                return (
                  <Pressable
                    key={v.id}
                    accessibilityRole="button"
                    onPress={() => setVoiceMessageId(v.id)}
                    style={{
                      minHeight: 44,
                      borderRadius: LUMO_RADIUS.pill,
                      borderWidth: 1,
                      borderColor: selected ? LUMO_COLORS.accent : LUMO_COLORS.border,
                      backgroundColor: selected ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
                      paddingHorizontal: 14,
                      justifyContent: "center",
                    }}
                  >
                    <AppText variant="caption" color={selected ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
                      {v.title}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {voiceMessageId === null ? (
            <AppTextInput label="Nội dung LUMO sẽ đọc" multiline numberOfLines={2} maxLength={300} value={ttsText} onChangeText={setTtsText} />
          ) : null}

          {errorMsg ? (
            <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: LUMO_COLORS.dangerSoft, padding: 12 }}>
              <AppText variant="label" color={LUMO_COLORS.danger}>{errorMsg}</AppText>
            </View>
          ) : null}

          <TouchButton size="lg" fullWidth loading={submitting} onPress={() => void handleSave()}>
            {editingSchedule ? "Cập nhật lịch nhắc" : "Lưu lịch nhắc"}
          </TouchButton>

          {editingSchedule && onDelete ? (
            <ScheduleDeleteSection disabled={submitting} onConfirmDelete={handleDeleteCurrent} />
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
