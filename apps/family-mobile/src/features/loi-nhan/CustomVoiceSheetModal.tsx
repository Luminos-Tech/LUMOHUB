import React, { useEffect, useRef, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Check, Mic, Pause, Play, RotateCcw, Square } from "lucide-react-native";
import { type AudioCodec, LUMO_RADIUS, formatDurationSec } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type RecordedVoiceDraft, useMobileVoiceRecorder } from "@/hooks/useMobileVoiceRecorder";
import { ApiError, apiClient } from "@/lib/api-client";
import { EXPO_AUDIO_UNAVAILABLE_MSG, useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
import { buildMobileVoiceUploadFile, discardLocalVoiceFile } from "@/lib/voice-audio";

interface CustomVoiceSheetModalProps {
  visible: boolean;
  householdId: number;
  codec: AudioCodec;
  isOffline: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function CustomVoiceSheetModal({
  visible,
  householdId,
  codec,
  isOffline,
  onClose,
  onSaved,
}: CustomVoiceSheetModalProps) {
  const { colors } = useLumoTheme();
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;

  const [title, setTitle] = useState("Lời nhắn thêm");
  const [draft, setDraft] = useState<RecordedVoiceDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const dismissedRef = useRef(false);

  const {
    isNativeAvailable,
    playing,
    didJustFinish,
    pause: pauseAudio,
    play: playAudio,
    replace: replaceAudio,
    seekTo: seekAudio,
    setPlaybackMode,
  } = useMobileAudioPlayer();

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
    if (!visible) {
      pauseAudio();
      void setPlaybackMode().catch(() => {});
    }
    setTitle("Lời nhắn thêm");
    setDraft((prev) => {
      if (prev?.uri) void discardLocalVoiceFile(prev.uri);
      return null;
    });
    setFeedback(null);
  }, [visible, pauseAudio, setPlaybackMode]);

  useEffect(() => () => {
    dismissedRef.current = true;
    pauseAudio();
    void setPlaybackMode().catch(() => {});
  }, [pauseAudio, setPlaybackMode]);

  const handleClose = () => {
    dismissedRef.current = true;
    pauseAudio();
    if (recorder.isRecording) void recorder.stopRecording();
    void setPlaybackMode().catch(() => {});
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
    if (isOffline) {
      setFeedback("Cần kết nối mạng để gửi lên Hub.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const cleanTitle = title.trim() || "Lời nhắn thêm";
      const uploadFile = buildMobileVoiceUploadFile(draft.uri, "custom");
      await apiClient.uploadVoice(householdId, "custom", cleanTitle, uploadFile, codec);
      await discardLocalVoiceFile(draft.uri);
      setDraft(null);
      await onSaved();
      onClose();
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : "Chưa lưu được lời nhắn.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSheetModal visible={visible} title="Ghi âm lời nhắn" onClose={handleClose}>
      <AppTextInput
        label="Tên lời nhắn"
        value={title}
        onChangeText={setTitle}
        maxLength={80}
        placeholder="VD: Nhắc ba uống nước..."
      />

      <View style={{ alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={recorder.isRecording ? "Dừng ghi âm" : "Bắt đầu ghi âm"}
          disabled={busy || isOffline}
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
            width: 64,
            height: 64,
            borderRadius: 32,
            backgroundColor: colors.danger,
            alignItems: "center",
            justifyContent: "center",
            opacity: busy || isOffline ? 0.5 : 1,
          }}
        >
          {recorder.isRecording ? (
            <Square size={22} color={colors.onAccent} fill={colors.onAccent} />
          ) : (
            <Mic size={26} color={colors.onAccent} />
          )}
        </Pressable>

        <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
          {recorder.isRecording
            ? `${formatDurationSec(recorder.elapsedMs)} / ${formatDurationSec(maxSeconds * 1000)}`
            : draft
              ? `Đã thu · ${formatDurationSec(draft.durationMs)}`
              : `Nhấn để thu (tối đa ${maxSeconds}s)`}
        </AppText>
      </View>

      {recorder.permissionDenied ? (
        <TouchButton size="sm" variant="secondary" onPress={() => void Linking.openSettings()}>
          Mở quyền Micro
        </TouchButton>
      ) : null}

      {draft ? (
        <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 }}>
          <TouchButton
            variant="secondary"
            size="sm"
            icon={playing ? <Pause size={15} color={colors.text} /> : <Play size={15} color={colors.accentInk} />}
            onPress={() => void handlePreview()}
          >
            {playing ? "Tạm dừng" : "Nghe thử"}
          </TouchButton>

          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <TouchButton
              size="sm"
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
              size="sm"
              loading={busy}
              disabled={isOffline}
              icon={<Check size={15} color={colors.onAccent} />}
              onPress={() => void handleSave()}
            >
              Lưu
            </TouchButton>
          </View>
        </View>
      ) : null}

      {feedback ? (
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={colors.dangerInk}>{feedback}</AppText>
        </View>
      ) : null}
    </SettingsSheetModal>
  );
}
