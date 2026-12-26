import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Mic, Pause, Play, RotateCcw, Send, Square, Volume2 } from "lucide-react-native";
import {
  LUMO_RADIUS,
  type AudioCodec,
  type QuickVoiceSummary,
  type VoiceRead,
  formatDurationSec,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type RecordedVoiceDraft, useMobileVoiceRecorder } from "@/hooks/useMobileVoiceRecorder";
import { ApiError, apiClient } from "@/lib/api-client";
import { useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
import { buildMobileVoiceUploadFile, discardLocalVoiceFile } from "@/lib/voice-audio";

interface QuickSpeakVoiceTabProps {
  householdId: number;
  hubId: number | null;
  codec?: AudioCodec;
  voices: VoiceRead[];
  quickVoices?: QuickVoiceSummary[];
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
  onError: (msg: string) => void;
  onVoicesChanged: () => Promise<void>;
  onSendVoiceId: (voiceId: number) => Promise<void>;
}

export function QuickSpeakVoiceTab({
  householdId,
  hubId,
  codec = "pcm_24k",
  voices,
  quickVoices,
  busy,
  onBusyChange,
  onError,
  onVoicesChanged,
  onSendVoiceId,
}: QuickSpeakVoiceTabProps) {
  const { colors } = useLumoTheme();
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const [draft, setDraft] = useState<RecordedVoiceDraft | null>(null);
  const player = useMobileAudioPlayer();

  useEffect(() => {
    if (player.didJustFinish) void player.seekTo(0);
  }, [player]);

  useEffect(() => () => {
    player.pause();
    void player.setPlaybackMode().catch(() => {});
    if (draft?.uri) void discardLocalVoiceFile(draft.uri);
  }, [draft?.uri, player]);

  const clearDraft = () => {
    player.pause();
    if (draft?.uri) void discardLocalVoiceFile(draft.uri);
    setDraft(null);
  };

  const recorder = useMobileVoiceRecorder({
    maxSeconds,
    onRecorded: (next) => {
      if (draft?.uri) void discardLocalVoiceFile(draft.uri);
      setDraft(next);
      player.replace({ uri: next.uri });
    },
    onError,
  });

  const handleUploadAndSend = async () => {
    if (!draft || !hubId || !householdId) return;
    onBusyChange(true);
    try {
      const uploadFile = buildMobileVoiceUploadFile(draft.uri, "custom");
      const uploaded = await apiClient.uploadVoice(householdId, "custom", "Lời nhắn nhanh", uploadFile, codec);
      clearDraft();
      await onVoicesChanged();
      await onSendVoiceId(uploaded.id);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Chưa gửi được bản ghi âm lên Hub.");
    } finally {
      onBusyChange(false);
    }
  };

  const savedItems = quickVoices && quickVoices.length > 0 ? quickVoices : voices;

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            accessibilityLabel={recorder.isRecording ? "Dừng ghi âm" : "Ghi âm nói qua Hub"}
            onPress={() => {
              if (recorder.isRecording) {
                void recorder.stopRecording();
              } else {
                clearDraft();
                void recorder.startRecording();
              }
            }}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.danger,
              alignItems: "center",
              justifyContent: "center",
              opacity: busy ? 0.5 : 1,
            }}
          >
            {recorder.isRecording ? (
              <Square size={17} color={colors.onAccent} fill={colors.onAccent} />
            ) : (
              <Mic size={20} color={colors.onAccent} />
            )}
          </Pressable>

          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <AppText variant="label" numberOfLines={1}>
              {recorder.isRecording
                ? `Đang thu · ${formatDurationSec(recorder.elapsedMs)} / ${formatDurationSec(maxSeconds * 1000)}`
                : draft
                  ? `Đã thu · ${formatDurationSec(draft.durationMs)}`
                  : "Ghi âm nói qua Hub"}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {recorder.isRecording ? "Chạm để dừng" : `Chạm micro để thu trực tiếp (tối đa ${maxSeconds}s)`}
            </AppText>
          </View>

          {draft && player.isNativeAvailable ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (player.playing) {
                  player.pause();
                } else {
                  void player.setPlaybackMode().then(() => player.play());
                }
              }}
              style={{
                minHeight: 34,
                borderRadius: LUMO_RADIUS.pill,
                backgroundColor: colors.bgMuted,
                paddingHorizontal: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              }}
            >
              {player.playing ? <Pause size={14} color={colors.accentInk} /> : <Play size={14} color={colors.accentInk} />}
              <AppText variant="caption" color={colors.accentInk}>
                {player.playing ? "Dừng" : "Nghe"}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {draft ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <TouchButton size="sm" variant="secondary" disabled={busy} icon={<RotateCcw size={15} color={colors.text} />} onPress={clearDraft}>
              Thu lại
            </TouchButton>
            <TouchButton size="sm" loading={busy} disabled={!hubId} icon={<Send size={15} color={colors.onAccent} />} onPress={() => void handleUploadAndSend()}>
              Phát ngay
            </TouchButton>
          </View>
        ) : null}
      </View>

      {savedItems.length > 0 ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 8 }}>
          <AppText variant="caption" color={colors.textMuted}>Bản thu đã lưu</AppText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {savedItems.map((v) => (
              <Pressable
                key={v.id}
                accessibilityRole="button"
                disabled={busy || !hubId}
                onPress={() => void onSendVoiceId(v.id)}
                style={{
                  minHeight: 36,
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: colors.bgMuted,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  opacity: busy || !hubId ? 0.5 : 1,
                }}
              >
                <Volume2 size={14} color={colors.accentInk} />
                <AppText variant="caption" color={colors.text} numberOfLines={1} style={{ fontFamily: "BeVietnamPro_600SemiBold", maxWidth: 190 }}>
                  {v.title}
                </AppText>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
