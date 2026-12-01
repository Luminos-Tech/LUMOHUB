import React, { useEffect, useRef, useState } from "react";
import { Alert, Linking, View } from "react-native";
import { Mic, Square, Trash2 } from "lucide-react-native";
import { type AudioCodec, LUMO_RADIUS, type VoiceRead, type VoiceSlotMeta } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type RecordedVoiceDraft, useMobileVoiceRecorder } from "@/features/loi-nhan/useMobileVoiceRecorder";
import { VoicePreviewBox } from "@/features/loi-nhan/VoicePreviewBox";
import { VoiceSampleScriptCard } from "@/features/loi-nhan/VoiceSampleScriptCard";
import { ApiError, apiClient } from "@/lib/api-client";
import { EXPO_AUDIO_UNAVAILABLE_MSG, useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
import { formatDurationSec } from "@/lib/format";
import { buildMobileVoiceUploadFile, discardLocalVoiceFile, downloadProtectedVoicePreview } from "@/lib/voice-audio";

interface VoiceSlotSheetModalProps {
  visible: boolean;
  slot: VoiceSlotMeta | null;
  voice: VoiceRead | undefined;
  householdId: number;
  hubId: number | null;
  codec: AudioCodec;
  isOffline: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function VoiceSlotSheetModal({
  visible,
  slot,
  voice,
  householdId,
  hubId,
  codec,
  isOffline,
  onClose,
  onChanged,
}: VoiceSlotSheetModalProps) {
  const { colors } = useLumoTheme();
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const [draft, setDraft] = useState<RecordedVoiceDraft | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [selectedScriptIdx, setSelectedScriptIdx] = useState(0);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const dismissedRef = useRef(false);
  const previewRequestRef = useRef(0);
  const draftUri = draft?.uri;

  useEffect(() => () => {
    if (draftUri) void discardLocalVoiceFile(draftUri);
  }, [draftUri]);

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
      setPreviewUri(nextDraft.uri);
      replaceAudio({ uri: nextDraft.uri });
      setFeedback({ type: "ok", msg: "Đã thu âm xong. Hãy nghe thử rồi bấm Lưu & Đồng bộ." });
    },
    onError: (msg) => {
      if (!dismissedRef.current) setFeedback({ type: "err", msg });
    },
  });

  useEffect(() => {
    previewRequestRef.current += 1;
    dismissedRef.current = !visible;
    if (!visible) pauseAudio();
    setDraft(null);
    setPreviewUri(null);
    setLoadingPreview(false);
    setSelectedScriptIdx(0);
    setQuietConfirm(false);
    setFeedback(null);
  }, [visible, slot?.slot_key, pauseAudio]);

  const handleCloseSheet = () => {
    dismissedRef.current = true;
    previewRequestRef.current += 1;
    pauseAudio();
    if (recorder.isRecording) void recorder.stopRecording();
    onClose();
  };

  const handleUploadDraft = async () => {
    if (!draft || !slot) return;
    setBusy(true);
    setFeedback(null);
    try {
      const uploadFile = buildMobileVoiceUploadFile(draft.uri, slot.slot_key);
      await apiClient.uploadVoice(householdId, slot.slot_key, slot.label, uploadFile, codec);
      setDraft(null);
      setPreviewUri(null);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã lưu và đồng bộ lời nhắn lên LUMO Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa tải lên được bản ghi âm." });
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePreview = async () => {
    if (playing) {
      pauseAudio();
      return;
    }
    if (!isNativeAvailable) {
      setFeedback({ type: "err", msg: EXPO_AUDIO_UNAVAILABLE_MSG });
      return;
    }
    const request = ++previewRequestRef.current;
    const isCurrent = () => request === previewRequestRef.current && !dismissedRef.current;
    setFeedback(null);
    try {
      await setPlaybackMode();
      if (!isCurrent()) return;
      if (draft?.uri) {
        if (previewUri !== draft.uri) {
          setPreviewUri(draft.uri);
          replaceAudio({ uri: draft.uri });
        }
        await seekAudio(0);
        if (isCurrent()) playAudio();
        return;
      }
      if (!voice) return;
      setLoadingPreview(true);
      const localWavUri = await downloadProtectedVoicePreview(voice.id);
      if (!isCurrent()) return;
      setPreviewUri(localWavUri);
      replaceAudio({ uri: localWavUri });
      await seekAudio(0);
      if (isCurrent()) playAudio();
    } catch (err) {
      if (isCurrent()) setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa phát được bản ghi nghe thử." });
    } finally {
      if (isCurrent()) setLoadingPreview(false);
    }
  };

  const handlePlayOnHub = async (overrideQuietHours: boolean) => {
    if (!hubId || !voice) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiClient.speakNow(hubId, {
        mode: "voice_slot",
        text: null,
        voice_message_id: voice.id,
        override_quiet_hours: overrideQuietHours,
      });
      setQuietConfirm(false);
      setFeedback({ type: "ok", msg: "Đã gửi lệnh phát lời nhắn ra LUMO Hub." });
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") setQuietConfirm(true);
      else setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể phát thử xuống Hub." });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!voice) return;
    setBusy(true);
    setFeedback(null);
    try {
      pauseAudio();
      await apiClient.deleteVoice(voice.id);
      setPreviewUri(null);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã xóa bản thu ở mục này." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa xóa được lời nhắn." });
    } finally {
      setBusy(false);
    }
  };

  const syncTone = !voice ? "offline" : voice.synced_to_hub_at ? "safe" : "warn";
  const syncLabel = !voice ? "Chưa thu" : voice.synced_to_hub_at ? "Đã lưu trên Hub" : "Đang chờ đồng bộ";
  const scripts = slot && slot.samplePhrases.length > 0 ? slot.samplePhrases : slot ? [slot.samplePhrase] : [];

  return (
    <SettingsSheetModal
      visible={visible && slot !== null}
      title={slot ? `${slot.order}. ${slot.label}` : "Studio lời nhắn"}
      subtitle={slot?.hint}
      onClose={handleCloseSheet}
    >
      {slot ? (
        <>
          <SurfaceCard style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <AppText variant="label" color={colors.textSecondary} style={{ flexShrink: 1 }}>
              Trạng thái đồng bộ trên Hub
            </AppText>
            <StatusBadge tone={syncTone} label={syncLabel} />
          </SurfaceCard>

          <VoiceSampleScriptCard
            scripts={scripts}
            selectedIdx={selectedScriptIdx}
            onSelect={setSelectedScriptIdx}
          />

          <VoicePreviewBox
            draft={draft}
            voice={voice}
            hubId={hubId}
            playing={playing}
            loadingPreview={loadingPreview}
            busy={busy}
            isOffline={isOffline}
            onTogglePreview={() => void handleTogglePreview()}
            onUploadDraft={() => void handleUploadDraft()}
            onDiscardDraft={() => { pauseAudio(); setDraft(null); setPreviewUri(null); }}
            onPlayOnHub={() => void handlePlayOnHub(false)}
          />

          <View style={{ flexDirection: "row", gap: 8 }}>
            {!recorder.isRecording ? (
              <TouchButton
                disabled={busy || isOffline}
                style={{ flex: 1 }}
                icon={<Mic size={16} color={colors.onAccent} />}
                onPress={() => { setFeedback(null); pauseAudio(); void recorder.startRecording(); }}
              >
                {voice || draft ? "Thu âm lại" : "Bấm để thu âm"}
              </TouchButton>
            ) : (
              <TouchButton
                variant="danger"
                style={{ flex: 1 }}
                icon={<Square size={16} color={colors.onAccent} />}
                onPress={() => void recorder.stopRecording()}
              >
                {`Dừng thu (${formatDurationSec(recorder.elapsedMs)} / ${maxSeconds}s)`}
              </TouchButton>
            )}

            {voice ? (
              <TouchButton
                variant="ghost"
                style={{ flexShrink: 0 }}
                disabled={busy || recorder.isRecording || isOffline}
                icon={<Trash2 size={16} color={colors.dangerInk} />}
                onPress={() => Alert.alert(
                  "Xóa lời nhắn gia đình?",
                  `Bạn có chắc muốn xóa bản thu ở mục "${slot.label}" khỏi ứng dụng và LUMO Hub?`,
                  [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => void handleDelete() }]
                )}
              >
                <AppText variant="label" color={colors.dangerInk}>Xóa</AppText>
              </TouchButton>
            ) : null}
          </View>

          {recorder.permissionDenied ? (
            <TouchButton variant="secondary" onPress={() => void Linking.openSettings()}>
              Mở Cài đặt quyền Micro
            </TouchButton>
          ) : null}

          {quietConfirm ? (
            <SurfaceCard tone="warn" style={{ gap: 10 }}>
              <AppText variant="label">
                Hiện đang trong Giờ yên tĩnh ban đêm. Bạn có muốn phát bản thu này ngay không?
              </AppText>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchButton style={{ flex: 1 }} onPress={() => void handlePlayOnHub(true)}>Vẫn phát ngay</TouchButton>
                <TouchButton variant="secondary" style={{ flex: 1 }} onPress={() => setQuietConfirm(false)}>Để sau</TouchButton>
              </View>
            </SurfaceCard>
          ) : null}

          {feedback ? (
            <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, padding: 12 }}>
              <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>{feedback.msg}</AppText>
            </View>
          ) : null}
        </>
      ) : null}
    </SettingsSheetModal>
  );
}
