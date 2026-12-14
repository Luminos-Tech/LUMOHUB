import React, { useEffect } from "react";
import { Pressable, View } from "react-native";
import { Check, Mic, Pause, Play, RotateCcw, Square } from "lucide-react-native";
import {
  LUMO_RADIUS,
  VOICE_SLOTS_ORDERED,
  type ScheduleType,
  type VoiceRead,
  type VoiceSlot,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { useMobileVoiceRecorder } from "@/features/loi-nhan/useMobileVoiceRecorder";
import { useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
import { formatDurationSec } from "@/lib/format";
import { discardLocalVoiceFile } from "@/lib/voice-audio";

export interface MobileScheduleVoiceDraft {
  uri: string;
  durationMs: number;
  slotKey: VoiceSlot;
}

interface ScheduleVoiceRecorderProps {
  scheduleType: ScheduleType;
  voices: VoiceRead[];
  voiceMessageId: number | null;
  draft: MobileScheduleVoiceDraft | null;
  onSelectVoiceId: (id: number) => void;
  onChangeDraft: (draft: MobileScheduleVoiceDraft | null) => void;
  onRecorderError: (msg: string) => void;
}

export function defaultSlotForScheduleType(
  scheduleType: ScheduleType,
  voices: VoiceRead[]
): VoiceSlot {
  if (scheduleType === "morning_greeting") return "greeting";
  if (scheduleType === "medicine") return "medicine";
  if (scheduleType === "checkin_prompt") return "checkin";
  if (scheduleType === "evening_care") return "health";
  const used = new Set(voices.map((v) => v.slot_key));
  const empty = VOICE_SLOTS_ORDERED.find((s) => !used.has(s.slot_key));
  return empty?.slot_key ?? "health";
}

export function ScheduleVoiceRecorder({
  scheduleType,
  voices,
  voiceMessageId,
  draft,
  onSelectVoiceId,
  onChangeDraft,
  onRecorderError,
}: ScheduleVoiceRecorderProps) {
  const { colors } = useLumoTheme();
  const slotKey = draft?.slotKey ?? defaultSlotForScheduleType(scheduleType, voices);
  const player = useMobileAudioPlayer();

  useEffect(() => {
    if (player.didJustFinish) void player.seekTo(0);
  }, [player]);

  const recorder = useMobileVoiceRecorder({
    maxSeconds: 30,
    onRecorded: (recorded) => {
      if (draft?.uri) void discardLocalVoiceFile(draft.uri);
      onChangeDraft({ uri: recorded.uri, durationMs: recorded.durationMs, slotKey });
      player.replace({ uri: recorded.uri });
    },
    onError: onRecorderError,
  });

  const clearDraft = () => {
    player.pause();
    if (draft?.uri) void discardLocalVoiceFile(draft.uri);
    onChangeDraft(null);
  };

  const occupiedSlots = new Set(voices.map((v) => v.slot_key));

  return (
    <View style={{ gap: 10 }}>
      <View
        style={{
          borderRadius: 16,
          backgroundColor: colors.surfaceElevated,
          padding: 12,
          gap: 10,
        }}
      >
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
                ? `Đang thu · ${formatDurationSec(recorder.elapsedMs)} / 00:30`
                : draft
                  ? `Đã thu · ${formatDurationSec(draft.durationMs)}`
                  : "Ghi âm giọng nhắc ba mẹ"}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {recorder.isRecording ? "Chạm để dừng" : "Chạm micro (tối đa 30s)"}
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
                    backgroundColor: colors.surface,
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
                  backgroundColor: colors.surface,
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

        {draft ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 6 }}>
            <AppText variant="caption" color={colors.textMuted}>
              Gắn vào ô lời nhắn Hub:
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {VOICE_SLOTS_ORDERED.map((slot) => {
                const selected = draft.slotKey === slot.slot_key;
                const occupied = occupiedSlots.has(slot.slot_key);
                return (
                  <Pressable
                    key={slot.slot_key}
                    accessibilityRole="button"
                    onPress={() => onChangeDraft({ ...draft, slotKey: slot.slot_key })}
                    style={{
                      minHeight: 30,
                      borderRadius: LUMO_RADIUS.pill,
                      backgroundColor: selected ? colors.accent : colors.surface,
                      paddingHorizontal: 10,
                      justifyContent: "center",
                    }}
                  >
                    <AppText variant="caption" color={selected ? colors.onAccent : colors.textSecondary}>
                      {`${slot.order}. ${slot.label}${occupied ? " *" : ""}`}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            {occupiedSlots.has(draft.slotKey) ? (
              <AppText variant="caption" color={colors.textMuted} style={{ fontSize: 10.5 }}>
                * Ghi đè bản thu hiện tại trong ô này trên Hub.
              </AppText>
            ) : null}
          </View>
        ) : null}
      </View>

      {voices.length > 0 ? (
        <View style={{ gap: 6 }}>
          <AppText variant="caption" color={colors.textMuted}>
            Hoặc chọn bản thu trên Hub:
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
