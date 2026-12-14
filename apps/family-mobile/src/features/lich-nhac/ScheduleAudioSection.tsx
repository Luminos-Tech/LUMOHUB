import React from "react";
import { Pressable, View } from "react-native";
import { Mic, Volume2 } from "lucide-react-native";
import { LUMO_RADIUS, type ScheduleType, type VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { useLumoTheme } from "@/context/ThemeContext";
import {
  type MobileScheduleVoiceDraft,
  ScheduleVoiceRecorder,
} from "@/features/lich-nhac/ScheduleVoiceRecorder";

interface ScheduleAudioSectionProps {
  scheduleType: ScheduleType;
  audioSource: "tts" | "voice";
  setAudioSource: (source: "tts" | "voice") => void;
  ttsText: string;
  setTtsText: (text: string) => void;
  voices: VoiceRead[];
  voiceMessageId: number | null;
  setVoiceMessageId: (id: number) => void;
  voiceDraft: MobileScheduleVoiceDraft | null;
  setVoiceDraft: (draft: MobileScheduleVoiceDraft | null) => void;
  onRecorderError: (msg: string) => void;
}

export function ScheduleAudioSection({
  scheduleType,
  audioSource,
  setAudioSource,
  ttsText,
  setTtsText,
  voices,
  voiceMessageId,
  setVoiceMessageId,
  voiceDraft,
  setVoiceDraft,
  onRecorderError,
}: ScheduleAudioSectionProps) {
  const { colors } = useLumoTheme();

  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
      <View style={{ paddingTop: 8 }}>
        {audioSource === "voice" ? (
          <Mic size={16} color={colors.textMuted} />
        ) : (
          <Volume2 size={16} color={colors.textMuted} />
        )}
      </View>

      <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
        <View
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: colors.bgMuted,
            padding: 3,
            gap: 2,
          }}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => setAudioSource("tts")}
            style={{
              minHeight: 32,
              borderRadius: LUMO_RADIUS.pill,
              paddingHorizontal: 12,
              justifyContent: "center",
              backgroundColor: audioSource === "tts" ? colors.surface : "transparent",
            }}
          >
            <AppText variant="caption" color={audioSource === "tts" ? colors.text : colors.textSecondary}>
              Giọng LUMO
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setAudioSource("voice");
              if (voiceMessageId === null && voices[0]) setVoiceMessageId(voices[0].id);
            }}
            style={{
              minHeight: 32,
              borderRadius: LUMO_RADIUS.pill,
              paddingHorizontal: 12,
              justifyContent: "center",
              backgroundColor: audioSource === "voice" ? colors.surface : "transparent",
            }}
          >
            <AppText variant="caption" color={audioSource === "voice" ? colors.text : colors.textSecondary}>
              Ghi âm
            </AppText>
          </Pressable>
        </View>

        {audioSource === "tts" ? (
          <AppTextInput
            multiline
            numberOfLines={2}
            maxLength={300}
            value={ttsText}
            onChangeText={setTtsText}
            placeholder="Nội dung LUMO sẽ đọc..."
          />
        ) : (
          <ScheduleVoiceRecorder
            scheduleType={scheduleType}
            voices={voices}
            voiceMessageId={voiceMessageId}
            draft={voiceDraft}
            onSelectVoiceId={setVoiceMessageId}
            onChangeDraft={setVoiceDraft}
            onRecorderError={onRecorderError}
          />
        )}
      </View>
    </View>
  );
}
