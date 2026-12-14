import React, { useEffect, useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Clock } from "lucide-react-native";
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
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { ScheduleAudioSection } from "@/features/lich-nhac/ScheduleAudioSection";
import { ScheduleCategoryRow } from "@/features/lich-nhac/ScheduleCategoryRow";
import { ScheduleDeleteSection } from "@/features/lich-nhac/ScheduleDeleteSection";
import type { MobileScheduleVoiceDraft } from "@/features/lich-nhac/ScheduleVoiceRecorder";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatDaysMaskVi } from "@/lib/format";
import { buildMobileVoiceUploadFile, discardLocalVoiceFile } from "@/lib/voice-audio";

interface ScheduleFormModalProps {
  visible: boolean;
  householdId: number;
  voices: VoiceRead[];
  editingSchedule: ScheduleRead | null;
  initialTime?: string;
  initialDaysMask?: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onVoicesChanged: () => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export function ScheduleFormModal({
  visible,
  householdId,
  voices,
  editingSchedule,
  initialTime,
  initialDaysMask,
  onClose,
  onSaved,
  onVoicesChanged,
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
      setTimeOfDay(initialTime ?? "08:00");
      setDaysMask(initialDaysMask ?? 127);
      setAudioSource("tts");
      setVoiceMessageId(null);
      setTtsText("Ba mẹ ơi, đến giờ uống thuốc rồi ạ.");
    }
  }, [visible, editingSchedule, initialTime, initialDaysMask]);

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

    setSubmitting(true);
    try {
      if (audioSource === "voice" && voiceDraft) {
        const file = buildMobileVoiceUploadFile(voiceDraft.uri, voiceDraft.slotKey);
        const vTitle = title.trim().slice(0, 100) || "Lời nhắc gia đình";
        const uploaded = await apiClient.uploadVoice(householdId, voiceDraft.slotKey, vTitle, file, "pcm_24k");
        chosenVoiceId = uploaded.id;
        void discardLocalVoiceFile(voiceDraft.uri);
        setVoiceDraft(null);
        await onVoicesChanged();
      }
      if (editingSchedule) {
        const parsedPatch = SchedulePatchSchema.safeParse({
          title, time_of_day: timeOfDay, days_mask: daysMask,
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
          days_mask: daysMask, voice_message_id: chosenVoiceId, tts_text: chosenTts, is_enabled: true,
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
    <SettingsSheetModal
      visible={visible}
      title={editingSchedule ? "Sửa lịch" : "Lịch mới"}
      onClose={onClose}
    >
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

      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ paddingTop: 8 }}>
          <Clock size={16} color={colors.textMuted} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <TextInput
              value={timeOfDay}
              onChangeText={setTimeOfDay}
              keyboardType={Platform.OS === "ios" ? "numbers-and-punctuation" : "default"}
              maxLength={5}
              placeholder="08:00"
              placeholderTextColor={colors.textMuted}
              style={{
                fontFamily: "Manrope_700Bold",
                fontSize: 16,
                color: colors.text,
                minHeight: 38,
                paddingHorizontal: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
            />
            <AppText variant="caption" color={colors.textSecondary}>
              {formatDaysMaskVi(daysMask)}
            </AppText>
          </View>

          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 4 }}>
            {WEEKDAY_BITS.map((day) => {
              const active = (daysMask & day.bit) !== 0;
              return (
                <Pressable
                  key={day.bit}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => toggleDayBit(day.bit)}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: active ? colors.accent : colors.bgMuted,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AppText variant="caption" color={active ? colors.onAccent : colors.textMuted} style={{ fontSize: 11.5 }}>
                    {day.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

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
          scheduleType={scheduleType}
          audioSource={audioSource}
          setAudioSource={setAudioSource}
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

      <TouchButton size="lg" fullWidth loading={submitting} onPress={() => void handleSave()}>
        Lưu
      </TouchButton>

      {editingSchedule && onDelete ? (
        <ScheduleDeleteSection disabled={submitting} onConfirmDelete={handleDeleteCurrent} />
      ) : null}
    </SettingsSheetModal>
  );
}
