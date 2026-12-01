import React from "react";
import { Pressable, View } from "react-native";
import { LUMO_RADIUS, type VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface ScheduleAudioSectionProps {
  audioSource: "tts" | "voice";
  setAudioSource: (source: "tts" | "voice") => void;
  ttsText: string;
  setTtsText: (text: string) => void;
  voices: VoiceRead[];
  voiceMessageId: number | null;
  setVoiceMessageId: (id: number) => void;
}

export function ScheduleAudioSection({
  audioSource,
  setAudioSource,
  ttsText,
  setTtsText,
  voices,
  voiceMessageId,
  setVoiceMessageId,
}: ScheduleAudioSectionProps) {
  const { colors } = useLumoTheme();

  return (
    <View style={{ gap: 8 }}>
      <AppText variant="label">Kiểu phát trên Hub</AppText>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton
          variant="secondary"
          size="sm"
          style={{
            flex: 1,
            borderColor: audioSource === "tts" ? colors.accent : colors.border,
            backgroundColor: audioSource === "tts" ? colors.accentSoft : colors.surface,
          }}
          onPress={() => setAudioSource("tts")}
        >
          <AppText variant="caption" color={audioSource === "tts" ? colors.accentInk : colors.textSecondary}>
            Giọng đọc LUMO
          </AppText>
        </TouchButton>
        <TouchButton
          variant="secondary"
          size="sm"
          disabled={voices.length === 0}
          style={{
            flex: 1,
            borderColor: audioSource === "voice" ? colors.accent : colors.border,
            backgroundColor: audioSource === "voice" ? colors.accentSoft : colors.surface,
          }}
          onPress={() => {
            setAudioSource("voice");
            if (voiceMessageId === null && voices[0]) setVoiceMessageId(voices[0].id);
          }}
        >
          <AppText variant="caption" color={audioSource === "voice" ? colors.accentInk : colors.textSecondary}>
            Giọng gia đình
          </AppText>
        </TouchButton>
      </View>

      {audioSource === "tts" ? (
        <AppTextInput
          label="Nội dung LUMO sẽ đọc"
          multiline
          numberOfLines={2}
          maxLength={300}
          value={ttsText}
          onChangeText={setTtsText}
        />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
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
                  borderColor: selected ? colors.accent : colors.border,
                  backgroundColor: selected ? colors.accentSoft : colors.surface,
                  paddingHorizontal: 14,
                  justifyContent: "center",
                }}
              >
                <AppText variant="caption" color={selected ? colors.accentInk : colors.textSecondary}>
                  {v.title}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}