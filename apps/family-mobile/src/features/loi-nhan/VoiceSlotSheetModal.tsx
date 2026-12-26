import { VoiceQuietHoursConfirmation } from "./VoiceQuietHoursConfirmation";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Linking, View } from "react-native";
import { Mic, Square, Trash2 } from "lucide-react-native";
import { isCustomVoiceSlot, type AudioCodec, LUMO_RADIUS, type VoiceRead, type VoiceSlotMeta, formatDurationSec } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SettingsSheetModal } from "@/components/ui/SettingsSheetModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type RecordedVoiceDraft, useMobileVoiceRecorder } from "@/hooks/useMobileVoiceRecorder";
import { VoicePreviewBox } from "@/features/loi-nhan/VoicePreviewBox";
import { VoiceSampleScriptCard } from "@/features/loi-nhan/VoiceSampleScriptCard";
import { ApiError, apiClient } from "@/lib/api-client";
import { EXPO_AUDIO_UNAVAILABLE_MSG, useMobileAudioPlayer } from "@/lib/expo-audio-runtime";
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
  const [playedOnHub, setPlayedOnHub] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const dismissedRef = useRef(false);
  const previewRequestRef = useRef(0);
  const playTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftUri = draft?.uri;

  useEffect(() => () => {
    if (draftUri) void discardLocalVoiceFile(draftUri);
    if (playTimerRef.current) clearTimeout(playTimerRef.current);
  }, [draftUri]);

  const {
    isNativeAvailable, playing, didJustFinish, pause: pauseAudio,
    play: playAudio, replace: replaceAudio, seekTo: seekAudio, setPlaybackMode,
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
      setErrorMsg(null);
    },
    onError: (msg) => {
      if (!dismissedRef.current) setErrorMsg(msg);
    },
  });

  const targetSlotKey = slot?.slot_key ?? voice?.slot_key ?? "";
  useEffect(() => () => {
    if (previewUri) void discardLocalVoiceFile(previewUri);
  }, [previewUri]);

  useEffect(() => {
    previewRequestRef.current += 1;
    dismissedRef.current = !visible;
    if (!visible) {
      pauseAudio();
      void setPlaybackMode().catch(() => {});
    }
    setDraft(null);
    setPreviewUri(null);
    setLoadingPreview(false);
    setSelectedScriptIdx(0);
    setPlayedOnHub(false);
    setQuietConfirm(false);
    setErrorMsg(null);
  }, [visible, targetSlotKey, pauseAudio, setPlaybackMode]);

  const handleCloseSheet = () => {
    dismissedRef.current = true;
    previewRequestRef.current += 1;
    pauseAudio();
    if (recorder.isRecording) void recorder.stopRecording();
    void setPlaybackMode().catch(() => {});
    onClose();
  };

  const isCustom = !slot && Boolean(voice && isCustomVoiceSlot(voice.slot_key));
  const sheetTitle = slot ? `${slot.order}. ${slot.label}` : voice?.title || "Lời nhắn";
  const uploadTitle = slot ? slot.label : voice?.title || "Lời nhắn thêm";

  const handleUploadDraft = async () => {
    if (!draft || !targetSlotKey) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const uploadFile = buildMobileVoiceUploadFile(draft.uri, targetSlotKey);
      await apiClient.uploadVoice(householdId, targetSlotKey, uploadTitle, uploadFile, codec);
      setDraft(null);
      setPreviewUri(null);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa tải lên được bản ghi âm.");
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePreview = async () => {
    if (playing) { pauseAudio(); return; }
    if (!isNativeAvailable) { setErrorMsg(EXPO_AUDIO_UNAVAILABLE_MSG); return; }
    const request = ++previewRequestRef.current;
    const isCurrent = () => request === previewRequestRef.current && !dismissedRef.current;
    setErrorMsg(null);
    try {
      await setPlaybackMode();
      if (!isCurrent()) return;
      if (draft?.uri) {
        if (previewUri !== draft.uri) { setPreviewUri(draft.uri); replaceAudio({ uri: draft.uri }); }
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
      if (isCurrent()) setErrorMsg(err instanceof ApiError ? err.message : "Chưa phát được bản ghi nghe thử.");
    } finally {
      if (isCurrent()) setLoadingPreview(false);
    }
  };

  const handlePlayOnHub = async (overrideQuietHours: boolean) => {
    if (!hubId || !voice) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiClient.speakNow(hubId, { mode: "voice_slot", text: null, voice_message_id: voice.id, override_quiet_hours: overrideQuietHours });
      setQuietConfirm(false);
      setPlayedOnHub(true);
      if (playTimerRef.current) clearTimeout(playTimerRef.current);
      playTimerRef.current = setTimeout(() => setPlayedOnHub(false), 2000);
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") setQuietConfirm(true);
      else setErrorMsg(err instanceof ApiError ? err.message : "Không thể phát thử xuống Hub.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!voice) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      pauseAudio();
      await apiClient.deleteVoice(voice.id);
      setPreviewUri(null);
      await onChanged();
      if (isCustom) onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa xóa được lời nhắn.");
    } finally {
      setBusy(false);
    }
  };

  const syncTone = !voice ? "offline" : isCustom || voice.synced_to_hub_at ? "safe" : "warn";
  const syncLabel = !voice ? "Chưa thu" : isCustom ? "Sẵn sàng" : voice.synced_to_hub_at ? "Đã đồng bộ" : "Chờ đồng bộ";
  const scripts = slot && slot.samplePhrases.length > 0 ? slot.samplePhrases : slot ? [slot.samplePhrase] : [];
  const activeModal = visible && (slot !== null || voice !== undefined);

  return (
    <SettingsSheetModal visible={activeModal} title={sheetTitle} onClose={handleCloseSheet}>
      {activeModal ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <AppText variant="label" color={colors.textSecondary} style={{ flexShrink: 1 }}>
              {isCustom ? "Phát qua Hub" : "Đồng bộ Hub"}
            </AppText>
            <StatusBadge tone={syncTone} label={syncLabel} />
          </View>
          {scripts.length > 0 ? (
            <VoiceSampleScriptCard scripts={scripts} selectedIdx={selectedScriptIdx} onSelect={setSelectedScriptIdx} />
          ) : null}

          <VoicePreviewBox
            draft={draft}
            voice={voice}
            hubId={hubId}
            playing={playing}
            loadingPreview={loadingPreview}
            busy={busy}
            playedOnHub={playedOnHub}
            isOffline={isOffline}
            onTogglePreview={() => void handleTogglePreview()}
            onUploadDraft={() => void handleUploadDraft()}
            onDiscardDraft={() => { pauseAudio(); setDraft(null); setPreviewUri(null); }}
            onPlayOnHub={() => void handlePlayOnHub(false)}
          />

          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            {!recorder.isRecording ? (
              <TouchButton
                size="sm"
                disabled={busy || isOffline}
                icon={<Mic size={16} color={colors.onAccent} />}
                onPress={() => { setErrorMsg(null); pauseAudio(); void recorder.startRecording(); }}
              >
                {voice || draft ? "Thu âm lại" : "Bấm để thu âm"}
              </TouchButton>
            ) : (
              <TouchButton
                size="sm"
                variant="danger"
                icon={<Square size={16} color={colors.onAccent} />}
                onPress={() => void recorder.stopRecording()}
              >
                {`Dừng thu (${formatDurationSec(recorder.elapsedMs)} / ${maxSeconds}s)`}
              </TouchButton>
            )}

            {voice ? (
              <TouchButton
                size="sm"
                variant="ghost"
                disabled={busy || recorder.isRecording || isOffline}
                icon={<Trash2 size={16} color={colors.dangerInk} />}
                onPress={() => Alert.alert(
                  "Xóa lời nhắn gia đình?",
                  `Bạn có chắc muốn xóa "${uploadTitle}" khỏi LUMO Hub?`,
                  [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => void handleDelete() }]
                )}
              >
                <AppText variant="label" color={colors.dangerInk}>Xóa</AppText>
              </TouchButton>
            ) : null}
          </View>

          {recorder.permissionDenied ? (
            <TouchButton size="sm" variant="secondary" onPress={() => void Linking.openSettings()}>Mở Cài đặt quyền Micro</TouchButton>
          ) : null}
          {quietConfirm ? <VoiceQuietHoursConfirmation onPlay={() => void handlePlayOnHub(true)} onCancel={() => setQuietConfirm(false)} /> : null}
          {errorMsg ? (
            <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.dangerSoft, padding: 12 }}>
              <AppText variant="caption" color={colors.dangerInk}>{errorMsg}</AppText>
            </View>
          ) : null}
        </>
      ) : null}
    </SettingsSheetModal>
  );
}
