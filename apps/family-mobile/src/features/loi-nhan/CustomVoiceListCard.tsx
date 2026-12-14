import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { ArrowUpRight, Pause, Play, Trash2 } from "lucide-react-native";
import { type AudioCodec, LUMO_RADIUS, VOICE_SLOTS_ORDERED, type VoiceSlot } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { type CustomVoiceMemo, deleteCustomVoiceMemo } from "@/lib/custom-voice-store";
import { EXPO_AUDIO_UNAVAILABLE_MSG, useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
import { formatDurationSec } from "@/lib/format";
import { buildMobileVoiceUploadFile } from "@/lib/voice-audio";

interface CustomVoiceListCardProps {
  memos: CustomVoiceMemo[];
  householdId: number;
  codec: AudioCodec;
  isOffline: boolean;
  onLocalChanged: () => Promise<void>;
  onHubSynced: () => Promise<void>;
}

export function CustomVoiceListCard({
  memos,
  householdId,
  codec,
  isOffline,
  onLocalChanged,
  onHubSynced,
}: CustomVoiceListCardProps) {
  const { colors } = useLumoTheme();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [assignId, setAssignId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const { isNativeAvailable, playing, didJustFinish, pause, play, replace, seekTo, setPlaybackMode } = useMobileAudioPlayer();

  useEffect(() => {
    if (didJustFinish) {
      setPlayingId(null);
      void seekTo(0);
    }
  }, [didJustFinish, seekTo]);

  useEffect(() => () => pause(), [pause]);

  if (memos.length === 0) return null;

  const handleTogglePlay = async (memo: CustomVoiceMemo) => {
    if (playingId === memo.id && playing) {
      pause();
      setPlayingId(null);
      return;
    }
    if (!isNativeAvailable) {
      setFeedback({ type: "err", msg: EXPO_AUDIO_UNAVAILABLE_MSG });
      return;
    }
    await setPlaybackMode();
    replace({ uri: memo.uri });
    await seekTo(0);
    setPlayingId(memo.id);
    play();
  };

  const handleAssign = async (memo: CustomVoiceMemo, slotKey: VoiceSlot, label: string) => {
    setBusyId(memo.id);
    setFeedback(null);
    try {
      const uploadFile = buildMobileVoiceUploadFile(memo.uri, slotKey);
      await apiClient.uploadVoice(householdId, slotKey, memo.title || label, uploadFile, codec);
      setAssignId(null);
      await onHubSynced();
      setFeedback({ type: "ok", msg: `Đã gắn vào ${label}.` });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa gắn được lên Hub." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (playingId === id) {
      pause();
      setPlayingId(null);
    }
    setBusyId(id);
    try {
      await deleteCustomVoiceMemo(id);
      await onLocalChanged();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SurfaceCard style={{ padding: 0, overflow: "hidden" }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 15,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <AppText variant="caption" color={colors.textMuted} style={{ fontFamily: "BeVietnamPro_700Bold" }}>
          BẢN THU THÊM
        </AppText>
        <AppText variant="caption" color={colors.textMuted}>
          Lưu trên máy
        </AppText>
      </View>

      {memos.map((memo, idx) => {
        const isPlaying = playingId === memo.id && playing;
        const isAssigning = assignId === memo.id;
        return (
          <View
            key={memo.id}
            style={{
              paddingHorizontal: 15,
              paddingVertical: 11,
              gap: 8,
              borderTopWidth: idx > 0 ? 1 : 0,
              borderTopColor: colors.border,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isPlaying ? `Tạm dừng ${memo.title}` : `Nghe ${memo.title}`}
                onPress={() => void handleTogglePlay(memo)}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: isPlaying ? colors.accent : colors.bgMuted,
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {isPlaying ? (
                  <Pause size={16} color={colors.onAccent} />
                ) : (
                  <Play size={16} color={colors.text} />
                )}
              </Pressable>

              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <AppText variant="label" numberOfLines={1}>{memo.title}</AppText>
                <AppText variant="num" color={colors.textMuted} style={{ fontSize: 12 }}>
                  {formatDurationSec(memo.durationMs)}
                </AppText>
              </View>

              <Pressable
                accessibilityRole="button"
                disabled={isOffline || busyId === memo.id}
                onPress={() => setAssignId(isAssigning ? null : memo.id)}
                style={{
                  minHeight: 34,
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: colors.bgMuted,
                  paddingHorizontal: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  opacity: isOffline || busyId === memo.id ? 0.45 : 1,
                }}
              >
                <ArrowUpRight size={14} color={colors.accentInk} />
                <AppText variant="caption" color={colors.accentInk}>Gắn Hub</AppText>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Xóa ${memo.title}`}
                disabled={busyId === memo.id}
                onPress={() => void handleDelete(memo.id)}
                style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" }}
              >
                <Trash2 size={16} color={colors.dangerInk} />
              </Pressable>
            </View>

            {isAssigning ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {VOICE_SLOTS_ORDERED.map((slot) => (
                  <Pressable
                    key={slot.slot_key}
                    accessibilityRole="button"
                    disabled={busyId === memo.id || isOffline}
                    onPress={() => void handleAssign(memo, slot.slot_key, slot.label)}
                    style={{
                      minHeight: 32,
                      borderRadius: LUMO_RADIUS.pill,
                      backgroundColor: colors.accentSoft,
                      paddingHorizontal: 10,
                      justifyContent: "center",
                    }}
                  >
                    <AppText variant="caption" color={colors.accentInk}>
                      {`${slot.order}. ${slot.label}`}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}

      {feedback ? (
        <View style={{ paddingHorizontal: 15, paddingBottom: 10 }}>
          <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>
            {feedback.msg}
          </AppText>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
