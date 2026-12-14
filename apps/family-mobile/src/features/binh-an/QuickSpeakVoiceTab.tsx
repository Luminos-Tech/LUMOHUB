import React, { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Mic, Pause, Play, RotateCcw, Send, Square, Volume2 } from "lucide-react-native";
import {
  LUMO_RADIUS,
  VOICE_SLOTS_ORDERED,
  type QuickVoiceSummary,
  type VoiceRead,
  type VoiceSlot,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type RecordedVoiceDraft, useMobileVoiceRecorder } from "@/features/loi-nhan/useMobileVoiceRecorder";
import { ApiError, apiClient } from "@/lib/api-client";
import { useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
import { formatDurationSec } from "@/lib/format";
import { buildMobileVoiceUploadFile, discardLocalVoiceFile } from "@/lib/voice-audio";

interface QuickSpeakVoiceTabProps {
  householdId: number;
  hubId: number | null;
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
  voices,
  quickVoices,
  busy,
  onBusyChange,
  onError,
  onVoicesChanged,
  onSendVoiceId,
}: QuickSpeakVoiceTabProps) {
  const { colors } = useLumoTheme();
  const usedSlots = useMemo(() => new Set(voices.map((v) => v.slot_key)), [voices]);
  const defaultSlot = useMemo(
    () => VOICE_SLOTS_ORDERED.find((s) => !usedSlots.has(s.slot_key))?.slot_key ?? "health",
    [usedSlots]
  );

  const [slotKey, setSlotKey] = useState<VoiceSlot>(defaultSlot);
  const [draft, setDraft] = useState<RecordedVoiceDraft | null>(null);
  const player = useMobileAudioPlayer();

  useEffect(() => {
    setSlotKey(defaultSlot);
  }, [defaultSlot]);

  useEffect(() => {
    if (player.didJustFinish) void player.seekTo(0);
  }, [player]);

  useEffect(() => () => {
    if (draft?.uri) void discardLocalVoiceFile(draft.uri);
  }, [draft?.uri]);

  const clearDraft = () => {
    player.pause();
    if (draft?.uri) void discardLocalVoiceFile(draft.uri);
    setDraft(null);
  };

  const recorder = useMobileVoiceRecorder({
    maxSeconds: 30,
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
      const uploadFile = buildMobileVoiceUploadFile(draft.uri, slotKey);
      const slotMeta = VOICE_SLOTS_ORDERED.find((s) => s.slot_key === slotKey);
      const title = slotMeta ? `${slotMeta.order}. ${slotMeta.label}` : "Lời nhắn nhanh";
      const uploaded = await apiClient.uploadVoice(householdId, slotKey, title, uploadFile, "pcm_24k");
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
                ? `Đang thu · ${formatDurationSec(recorder.elapsedMs)} / 00:30`
                : draft
                  ? `Đã thu · ${formatDurationSec(draft.durationMs)}`
                  : "Ghi âm nói qua Hub"}
            </AppText>
            <AppText variant="caption" color={colors.textMuted}>
              {recorder.isRecording ? "Chạm để dừng" : "Chạm micro để thu trực tiếp (tối đa 30s)"}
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
                backgroundColor: colors.surface,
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
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 8 }}>
            <AppText variant="caption" color={colors.textMuted}>
              Ô lời nhắn trên Hub:
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {VOICE_SLOTS_ORDERED.map((slot) => {
                const active = slotKey === slot.slot_key;
                const occupied = usedSlots.has(slot.slot_key);
                return (
                  <Pressable
                    key={slot.slot_key}
                    accessibilityRole="button"
                    onPress={() => setSlotKey(slot.slot_key)}
                    style={{
                      minHeight: 30,
                      borderRadius: LUMO_RADIUS.pill,
                      backgroundColor: active ? colors.accent : colors.surface,
                      paddingHorizontal: 10,
                      justifyContent: "center",
                    }}
                  >
                    <AppText variant="caption" color={active ? colors.onAccent : colors.textSecondary}>
                      {`${slot.order}. ${slot.label}${occupied ? " *" : ""}`}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchButton variant="secondary" disabled={busy} icon={<RotateCcw size={15} color={colors.text} />} onPress={clearDraft}>
                Thu lại
              </TouchButton>
              <TouchButton style={{ flex: 1 }} loading={busy} disabled={!hubId} icon={<Send size={15} color={colors.onAccent} />} onPress={() => void handleUploadAndSend()}>
                Phát ngay
              </TouchButton>
            </View>
          </View>
        ) : null}
      </View>

      {savedItems.length > 0 ? (
        <View style={{ gap: 8 }}>
          <AppText variant="caption" color={colors.textMuted}>Bản thu đã lưu</AppText>
          {savedItems.map((v) => (
            <TouchButton
              key={v.id}
              variant="secondary"
              fullWidth
              disabled={busy || !hubId}
              icon={<Volume2 size={17} color={colors.accentInk} />}
              onPress={() => void onSendVoiceId(v.id)}
            >
              {v.title}
            </TouchButton>
          ))}
        </View>
      ) : null}
    </View>
  );
}
