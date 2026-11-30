import React, { useEffect, useState } from "react";
import { Alert, Linking, View } from "react-native";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Mic, Square, Trash2 } from "lucide-react-native";
import { type AudioCodec, LUMO_RADIUS, type VoiceRead, type VoiceSlotMeta } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { type RecordedVoiceDraft, useMobileVoiceRecorder } from "@/features/loi-nhan/useMobileVoiceRecorder";
import { VoicePreviewBox } from "@/features/loi-nhan/VoicePreviewBox";
import { ApiError, apiClient } from "@/lib/api-client";
import { formatDurationSec } from "@/lib/format";
import { buildMobileVoiceUploadFile, downloadProtectedVoicePreview } from "@/lib/voice-audio";

interface VoiceSlotCardProps {
  slot: VoiceSlotMeta;
  voice: VoiceRead | undefined;
  householdId: number;
  hubId: number | null;
  codec: AudioCodec;
  isOffline: boolean;
  onChanged: () => Promise<void>;
}

export function VoiceSlotCard({
  slot,
  voice,
  householdId,
  hubId,
  codec,
  isOffline,
  onChanged,
}: VoiceSlotCardProps) {
  const { colors } = useLumoTheme();
  const maxSeconds = codec === "pcm_16k" ? 15 : 30;
  const [draft, setDraft] = useState<RecordedVoiceDraft | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [quietConfirm, setQuietConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const player = useAudioPlayer(null);
  const playerStatus = useAudioPlayerStatus(player);

  useEffect(() => {
    if (playerStatus.didJustFinish) void player.seekTo(0);
  }, [playerStatus.didJustFinish, player]);

  const recorder = useMobileVoiceRecorder({
    maxSeconds,
    onRecorded: (nextDraft) => {
      setDraft(nextDraft);
      setPreviewUri(nextDraft.uri);
      setFeedback({ type: "ok", msg: "Đã thu âm xong. Hãy nghe thử rồi bấm Lưu lên Hub." });
    },
    onError: (msg) => setFeedback({ type: "err", msg }),
  });

  const handleUploadDraft = async () => {
    if (!draft) return;
    setBusy(true);
    setFeedback(null);
    try {
      const uploadFile = buildMobileVoiceUploadFile(draft.uri, slot.slot_key);
      await apiClient.uploadVoice(householdId, slot.slot_key, slot.label, uploadFile, codec);
      setDraft(null);
      setPreviewUri(null);
      await onChanged();
      setFeedback({ type: "ok", msg: "Đã lưu lời nhắn và đồng bộ về LUMO Hub." });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa tải lên được bản ghi âm." });
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePreview = async () => {
    if (playerStatus.playing) {
      player.pause();
      return;
    }
    setFeedback(null);
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (draft?.uri) {
        if (previewUri !== draft.uri) {
          setPreviewUri(draft.uri);
          player.replace({ uri: draft.uri });
        }
        if (playerStatus.didJustFinish) await player.seekTo(0);
        player.play();
        return;
      }
      if (!voice) return;
      setLoadingPreview(true);
      const localWavUri = await downloadProtectedVoicePreview(voice.id);
      setPreviewUri(localWavUri);
      player.replace({ uri: localWavUri });
      await player.seekTo(0);
      player.play();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Chưa phát được bản ghi nghe thử." });
    } finally {
      setLoadingPreview(false);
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
      if (err instanceof ApiError && err.code === "QUIET_HOURS_ACTIVE") {
        setQuietConfirm(true);
      } else {
        setFeedback({ type: "err", msg: err instanceof ApiError ? err.message : "Không thể phát thử xuống Hub." });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!voice) return;
    setBusy(true);
    setFeedback(null);
    try {
      player.pause();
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
  const syncLabel = !voice ? "Chưa thu" : voice.synced_to_hub_at ? "Sẵn sàng trên Hub" : "Đang đồng bộ";

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="caption" color={colors.textMuted} style={{ fontFamily: "BeVietnamPro_700Bold" }}>
            Mục {slot.order}
          </AppText>
          <AppText variant="h2">{slot.label}</AppText>
          <AppText variant="secondary">{slot.hint}</AppText>
        </View>
        <StatusBadge tone={syncTone} label={syncLabel} />
      </View>

      {!voice && !draft ? (
        <View style={{ borderLeftWidth: 2, borderLeftColor: colors.accentInk, paddingLeft: 10, paddingVertical: 2 }}>
          <AppText variant="caption" color={colors.textSecondary} style={{ fontStyle: "italic" }}>
            Gợi ý: &ldquo;{slot.samplePhrase}&rdquo;
          </AppText>
        </View>
      ) : null}

      <VoicePreviewBox
        draft={draft}
        voice={voice}
        hubId={hubId}
        playing={playerStatus.playing}
        loadingPreview={loadingPreview}
        busy={busy}
        isOffline={isOffline}
        onTogglePreview={() => void handleTogglePreview()}
        onUploadDraft={() => void handleUploadDraft()}
        onDiscardDraft={() => {
          player.pause();
          setDraft(null);
          setPreviewUri(null);
        }}
        onPlayOnHub={() => void handlePlayOnHub(false)}
      />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {!recorder.isRecording ? (
          <TouchButton
            disabled={busy || isOffline}
            icon={<Mic size={16} color={colors.onAccent} />}
            onPress={() => {
              setFeedback(null);
              player.pause();
              void recorder.startRecording();
            }}
          >
            {voice || draft ? "Thu âm lại" : "Bấm để thu âm"}
          </TouchButton>
        ) : (
          <TouchButton
            variant="danger"
            icon={<Square size={16} color={colors.onAccent} />}
            onPress={() => void recorder.stopRecording()}
          >
            Dừng thu ({formatDurationSec(recorder.elapsedMs)} / {maxSeconds}s)
          </TouchButton>
        )}

        {voice ? (
          <TouchButton
            variant="ghost"
            disabled={busy || recorder.isRecording || isOffline}
            icon={<Trash2 size={16} color={colors.dangerInk} />}
            onPress={() =>
              Alert.alert(
                "Xóa lời nhắn gia đình?",
                `Bạn có chắc muốn xóa bản thu ở mục "${slot.label}" khỏi ứng dụng và LUMO Hub?`,
                [
                  { text: "Hủy", style: "cancel" },
                  { text: "Xóa", style: "destructive", onPress: () => void handleDelete() },
                ]
              )
            }
          >
            <AppText variant="label" color={colors.dangerInk}>Xóa</AppText>
          </TouchButton>
        ) : null}

        {recorder.permissionDenied ? (
          <TouchButton variant="secondary" onPress={() => void Linking.openSettings()}>
            Mở Cài đặt quyền Micro
          </TouchButton>
        ) : null}
      </View>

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
        <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: feedback.type === "ok" ? colors.safeSoft : colors.dangerSoft, padding: 10 }}>
          <AppText variant="caption" color={feedback.type === "ok" ? colors.safeInk : colors.dangerInk}>{feedback.msg}</AppText>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
