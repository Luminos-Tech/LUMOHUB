import React from "react";
import { View } from "react-native";
import { Pause, Play, UploadCloud, Volume2 } from "lucide-react-native";
import type { VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import type { RecordedVoiceDraft } from "@/features/loi-nhan/useMobileVoiceRecorder";
import { formatDurationSec } from "@/lib/format";

interface VoicePreviewBoxProps {
  draft: RecordedVoiceDraft | null;
  voice: VoiceRead | undefined;
  hubId: number | null;
  playing: boolean;
  loadingPreview: boolean;
  busy: boolean;
  isOffline: boolean;
  onTogglePreview: () => void;
  onUploadDraft: () => void;
  onDiscardDraft: () => void;
  onPlayOnHub: () => void;
}

export function VoicePreviewBox({
  draft,
  voice,
  hubId,
  playing,
  loadingPreview,
  busy,
  isOffline,
  onTogglePreview,
  onUploadDraft,
  onDiscardDraft,
  onPlayOnHub,
}: VoicePreviewBoxProps) {
  const { colors } = useLumoTheme();

  if (draft) {
    return (
      <SurfaceCard elevated style={{ gap: 10 }}>
        <AppText variant="label" color={colors.accentInk}>
          Bản thu nháp ({formatDurationSec(draft.durationMs)})
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <TouchButton
            variant="secondary"
            icon={playing ? <Pause size={16} color={colors.text} /> : <Play size={16} color={colors.accentInk} />}
            onPress={onTogglePreview}
          >
            {playing ? "Tạm dừng" : "Nghe thử"}
          </TouchButton>
          <TouchButton loading={busy} disabled={isOffline} icon={<UploadCloud size={16} color={colors.onAccent} />} onPress={onUploadDraft}>
            Lưu lên LUMO Hub
          </TouchButton>
          <TouchButton variant="ghost" disabled={busy} onPress={onDiscardDraft}>Hủy nháp</TouchButton>
        </View>
      </SurfaceCard>
    );
  }

  if (!voice) return null;

  return (
    <SurfaceCard elevated style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <AppText variant="num" color={colors.textSecondary}>
          Thời lượng: {formatDurationSec(voice.duration_ms)}
        </AppText>
        <AppText variant="caption">Sẵn sàng phát qua loa</AppText>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <TouchButton
          variant="secondary"
          loading={loadingPreview}
          disabled={isOffline}
          icon={playing ? <Pause size={16} color={colors.text} /> : <Play size={16} color={colors.accentInk} />}
          onPress={onTogglePreview}
        >
          {playing ? "Tạm dừng" : "Nghe bản đã lưu"}
        </TouchButton>
        <TouchButton variant="secondary" disabled={busy || !hubId || isOffline} icon={<Volume2 size={16} color={colors.accentInk} />} onPress={onPlayOnHub}>
          Phát ra loa Hub
        </TouchButton>
      </View>
    </SurfaceCard>
  );
}
