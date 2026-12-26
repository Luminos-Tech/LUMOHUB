import React, { useEffect } from "react";
import { Pressable, View } from "react-native";
import { Check, Mic, Pause, Play, RotateCcw, Square } from "lucide-react-native";
import type { VoiceRead, VoiceUploadSlot } from "@lumohub/family-shared";
import { LUMO_RADIUS, formatDurationSec } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { useMobileVoiceRecorder } from "@/hooks/useMobileVoiceRecorder";
import { useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
import { discardLocalVoiceFile } from "@/lib/voice-audio";

export interface MobileScheduleVoiceDraft {
  uri: string;
  durationMs: number;
  slotKey: VoiceUploadSlot;
}

interface ScheduleVoiceRecorderProps {
  maxSeconds?: number;
  voices: VoiceRead[];
  voiceMessageId: number | null;
  draft: MobileScheduleVoiceDraft | null;
  onSelectVoiceId: (id: number) => void;
  onChangeDraft: (draft: MobileScheduleVoiceDraft | null) => void;
  onRecorderError: (msg: string) => void;
}

export function ScheduleVoiceRecorder({
  maxSeconds = 30,
  voices,
  voiceMessageId,
  draft,
  onSelectVoiceId,
  onChangeDraft,
  onRecorderError,
}: ScheduleVoiceRecorderProps) {
  const { colors } = useLumoTheme();
  const player = useMobileAudioPlayer();

  useEffect(() => {
    if (player.didJustFinish) void player.seekTo(0);
  }, [player]);

  useEffect(() => () => {
    player.pause();
    void player.setPlaybackMode().catch(() => {});
  }, [player]);

  const recorder = useMobileVoiceRecorder({
    maxSeconds,
    onRecorded: (recorded) => {
      if (draft?.uri) void discardLocalVoiceFile(draft.uri);
      onChangeDraft({ uri: recorded.uri, durationMs: recorded.durationMs, slotKey: "custom" });
      player.replace({ uri: recorded.uri });
    },
    onError: onRecorderError,
  });

  const clearDraft = () => {
    player.pause();
    if (draft?.uri) void discardLocalVoiceFile(draft.uri);
    onChangeDraft(null);
  };

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={recorder.isRecording ? "Dừng ghi âm" : "Ghi âm giọng nhắc"}
          onPress={() => {
            if (recorder.isRecording) {
              void recorder.stopRecording();
            } else {
              clearDraft();
              void recorder.startRecording();
            }
          }}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: colors.danger,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {recorder.isRecording ? (
            <Square size={16} color={colors.onAccent} fill={colors.onAccent} />
          ) : (
            <Mic size={18} color={colors.onAccent} />
          )}
        </Pressable>

        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <AppText variant="label" numberOfLines={1}>
            {recorder.isRecording
              ? `Đang thu · ${formatDurationSec(recorder.elapsedMs)} / ${formatDurationSec(maxSeconds * 1000)}`
              : draft
                ? `Đã thu · ${formatDurationSec(draft.durationMs)}`
                : "Ghi âm giọng nhắc ba mẹ"}
          </AppText>
          <AppText variant="caption" color={colors.textMuted}>
            {recorder.isRecording ? "Chạm để dừng" : `Chạm micro (tối đa ${maxSeconds}s)`}
          </AppText>
        </View>

        {draft ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {player.isNativeAvailable ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={player.playing ? "Tạm dừng nghe thử" : "Nghe thử"}
                onPress={() => {
                  if (player.playing) {
                    player.pause();
                  } else {
                    void player.setPlaybackMode().then(() => player.play());
                  }
                }}
                style={{
                  minHeight: 32,
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: colors.bgMuted,
                  paddingHorizontal: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                {player.playing ? (
                  <Pause size={13} color={colors.accentInk} />
                ) : (
                  <Play size={13} color={colors.accentInk} />
                )}
                <AppText variant="caption" color={colors.accentInk}>
                  {player.playing ? "Dừng" : "Nghe"}
                </AppText>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Thu lại"
              onPress={clearDraft}
              style={{
                minHeight: 32,
                borderRadius: LUMO_RADIUS.pill,
                backgroundColor: colors.bgMuted,
                paddingHorizontal: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              }}
            >
              <RotateCcw size={13} color={colors.textSecondary} />
              <AppText variant="caption" color={colors.textSecondary}>Thu lại</AppText>
            </Pressable>
          </View>
        ) : null}
      </View>

      {voices.length > 0 ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 6 }}>
          <AppText variant="caption" color={colors.textMuted}>
            Hoặc chọn bản thu đã có:
          </AppText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {voices.map((v) => {
              const selected = !draft && voiceMessageId === v.id;
              return (
                <Pressable
                  key={v.id}
                  accessibilityRole="button"
                  onPress={() => {
                    clearDraft();
                    onSelectVoiceId(v.id);
                  }}
                  style={{
                    minHeight: 34,
                    borderRadius: LUMO_RADIUS.pill,
                    backgroundColor: selected ? colors.accentSoft : colors.bgMuted,
                    paddingHorizontal: 11,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                  }}
                >
                  {selected ? <Check size={13} color={colors.accentInk} /> : null}
                  <AppText variant="caption" color={selected ? colors.accentInk : colors.textSecondary}>
                    {v.title}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}
