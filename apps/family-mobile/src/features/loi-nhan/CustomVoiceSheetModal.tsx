import React, { useEffect, useRef, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Check, Mic, Pause, Play, RotateCcw, Square } from "lucide-react-native";
import {
  type AudioCodec,
  LUMO_RADIUS,
  VOICE_SLOTS_ORDERED,
  type VoiceSlot,
} from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type RecordedVoiceDraft, useMobileVoiceRecorder } from "@/features/loi-nhan/useMobileVoiceRecorder";
import { ApiError, apiClient } from "@/lib/api-client";
import { saveCustomVoiceMemo } from "@/lib/custom-voice-store";
import { EXPO_AUDIO_UNAVAILABLE_MSG, useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
import { formatDurationSec } from "@/lib/format";
import { buildMobileVoiceUploadFile, discardLocalVoiceFile } from "@/lib/voice-audio";

interface CustomVoiceSheetModalProps {
  visible: boolean;
  householdId: number;
  codec: AudioCodec;
  isOffline: boolean;
  onClose: () => void;
  onLocalSaved: () => Promise<void>;
  onHubSynced: () => Promise<void>;
}

export function CustomVoiceSheetModal({
  visible,
  householdId,
  codec,
  isOffline,
  onClose,
  onLocalSaved,
  onHubSynced,
}: CustomVoiceSheetModalProps) {
  const { colors } = useLumoTheme();
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;

  const [title, setTitle] = useState("Lời nhắn thêm");
  const [targetSlot, setTargetSlot] = useState<"local" | VoiceSlot>("local");
  const [draft, setDraft] = useState<RecordedVoiceDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const dismissedRef = useRef(false);

  const { isNativeAvailable, playing, didJustFinish, pause: pauseAudio, play: playAudio, replace: replaceAudio, seekTo: seekAudio, setPlaybackMode } = useMobileAudioPlayer();

  useEffect(() => {
    if (didJustFinish) void seekAudio(0);
  }, [didJustFinish, seekAudio]);

  const recorder = useMobileVoiceRecorder({
    maxSeconds,
    onRecorded: (nextDraft) => {
      if (dismissedRef.current) {
        void discardLocalVoiceFile(nextDraft.uri);
        return;
      }
      setDraft(nextDraft);
      replaceAudio({ uri: nextDraft.uri });
      setFeedback(null);
    },
    onError: (msg) => {
      if (!dismissedRef.current) setFeedback(msg);
    },
  });

  useEffect(() => {
    dismissedRef.current = !visible;
    if (!visible) pauseAudio();
    setTitle("Lời nhắn thêm");
    setTargetSlot("local");
    setDraft(null);
    setFeedback(null);
  }, [visible, pauseAudio]);

  const handleClose = () => {
    dismissedRef.current = true;
    pauseAudio();
    if (recorder.isRecording) void recorder.stopRecording();
    if (draft?.uri) void discardLocalVoiceFile(draft.uri);
    setDraft(null);
    onClose();
  };

  const handlePreview = async () => {
    if (!draft) return;
    if (playing) {
      pauseAudio();
      return;
    }
    if (!isNativeAvailable) {
      setFeedback(EXPO_AUDIO_UNAVAILABLE_MSG);
      return;
    }
    await setPlaybackMode();
    await seekAudio(0);
    playAudio();
  };

  const handleSave = async () => {
    if (!draft) return;
    setBusy(true);
    setFeedback(null);
    try {
      const cleanTitle = title.trim() || "Lời nhắn thêm";
      if (targetSlot === "local") {
        await saveCustomVoiceMemo(householdId, cleanTitle, draft.uri, draft.durationMs);
        await discardLocalVoiceFile(draft.uri);
        setDraft(null);
        await onLocalSaved();
      } else {
        if (isOffline) {
          setFeedback("Cần kết nối mạng để gửi lên Hub.");
          setBusy(false);
          return;
        }
        const uploadFile = buildMobileVoiceUploadFile(draft.uri, targetSlot);
        await apiClient.uploadVoice(householdId, targetSlot, cleanTitle, uploadFile, codec);
        await discardLocalVoiceFile(draft.uri);
        setDraft(null);
        await onHubSynced();
      }
      onClose();
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : "Chưa lưu được bản thu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSheetModal visible={visible} title="Ghi âm thêm" onClose={handleClose}>
      <AppTextInput
        value={title}
        onChangeText={setTitle}
        maxLength={80}
        placeholder="Tên lời nhắn..."
      />

      <View style={{ alignItems: "center", gap: 10, paddingVertical: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={recorder.isRecording ? "Dừng ghi âm" : "Bắt đầu ghi âm"}
          disabled={busy}
          onPress={() => {
            if (recorder.isRecording) {
              void recorder.stopRecording();
            } else {
              setFeedback(null);
              pauseAudio();
              void recorder.startRecording();
            }
          }}
          style={{
            width: 66,
            height: 66,
            borderRadius: 33,
            backgroundColor: colors.danger,
            alignItems: "center",
            justifyContent: "center",
            opacity: busy ? 0.5 : 1,
          }}
        >
          {recorder.isRecording ? (
            <Square size={24} color={colors.onAccent} fill={colors.onAccent} />
          ) : (
            <Mic size={28} color={colors.onAccent} />
          )}
        </Pressable>

        <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
          {recorder.isRecording
            ? `${formatDurationSec(recorder.elapsedMs)} / ${formatDurationSec(maxSeconds * 1000)}`
            : draft
              ? `Đã thu · ${formatDurationSec(draft.durationMs)}`
              : `Nhấn để ghi âm (tối đa ${maxSeconds}s)`}
        </AppText>
      </View>

      {recorder.permissionDenied ? (
        <TouchButton variant="secondary" onPress={() => void Linking.openSettings()}>
          Mở quyền Micro
        </TouchButton>
      ) : null}

      {draft ? (
        <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
          <TouchButton
            variant="secondary"
            size="sm"
            fullWidth
            icon={playing ? <Pause size={15} color={colors.text} /> : <Play size={15} color={colors.accentInk} />}
            onPress={() => void handlePreview()}
          >
            {playing ? "Tạm dừng" : "Nghe thử"}
          </TouchButton>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTargetSlot("local")}
              style={{
                minHeight: 34,
                borderRadius: LUMO_RADIUS.pill,
                paddingHorizontal: 11,
                justifyContent: "center",
                backgroundColor: targetSlot === "local" ? colors.accentSoft : colors.bgMuted,
              }}
            >
              <AppText variant="caption" color={targetSlot === "local" ? colors.accentInk : colors.textSecondary}>
                Trên máy
              </AppText>
            </Pressable>
            {VOICE_SLOTS_ORDERED.map((s) => {
              const active = targetSlot === s.slot_key;
              return (
                <Pressable
                  key={s.slot_key}
                  accessibilityRole="button"
                  onPress={() => setTargetSlot(s.slot_key)}
                  style={{
                    minHeight: 34,
                    borderRadius: LUMO_RADIUS.pill,
                    paddingHorizontal: 11,
                    justifyContent: "center",
                    backgroundColor: active ? colors.accentSoft : colors.bgMuted,
                  }}
                >
                  <AppText variant="caption" color={active ? colors.accentInk : colors.textSecondary}>
                    {`${s.order}. ${s.label}`}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchButton
              variant="secondary"
              disabled={busy}
              icon={<RotateCcw size={15} color={colors.textSecondary} />}
              onPress={() => {
                pauseAudio();
                if (draft.uri) void discardLocalVoiceFile(draft.uri);
                setDraft(null);
              }}
            >
              Thu lại
            </TouchButton>
            <TouchButton
              style={{ flex: 1 }}
              loading={busy}
              icon={<Check size={16} color={colors.onAccent} />}
              onPress={() => void handleSave()}
            >
              Lưu
            </TouchButton>
          </View>
        </View>
      ) : (
        <AppText variant="caption" color={colors.textMuted} style={{ textAlign: "center" }}>
          Lưu trên máy hoặc chọn gắn vào 1 trong 4 ô Hub.
        </AppText>
      )}

      {feedback ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={colors.dangerInk}>{feedback}</AppText>
        </View>
      ) : null}
    </SettingsSheetModal>
  );
}
