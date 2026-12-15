import React from "react";
import { View } from "react-native";
import { Check, Pause, Play, RotateCcw, Volume2 } from "lucide-react-native";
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
  playedOnHub?: boolean;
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
  playedOnHub = false,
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
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <AppText variant="label" color={colors.accentInk} style={{ flexShrink: 1 }}>
            Bản nháp
          </AppText>
          <AppText variant="num" color={colors.textSecondary} style={{ fontSize: 12.5 }}>
            {formatDurationSec(draft.durationMs)}
          </AppText>
        </View>
        <TouchButton
          variant="secondary"
          fullWidth
          icon={playing ? <Pause size={16} color={colors.text} /> : <Play size={16} color={colors.accentInk} />}
          onPress={onTogglePreview}
        >
          {playing ? "Tạm dừng" : "Nghe thử"}
        </TouchButton>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchButton
            style={{ flex: 1 }}
            loading={busy}
            disabled={isOffline}
            icon={<Check size={16} color={colors.onAccent} />}
            onPress={onUploadDraft}
          >
            Lưu
          </TouchButton>
          <TouchButton
            variant="secondary"
            style={{ flex: 1 }}
            disabled={busy}
            icon={<RotateCcw size={15} color={colors.textSecondary} />}
            onPress={onDiscardDraft}
          >
            Bỏ
          </TouchButton>
        </View>
      </SurfaceCard>
    );
  }

  if (!voice) return null;

  return (
    <SurfaceCard elevated style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <AppText variant="num" color={colors.textSecondary} style={{ flexShrink: 1 }}>
          Bản hiện tại · {formatDurationSec(voice.duration_ms)}
        </AppText>
        <AppText variant="caption" color={colors.safeInk} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
          Sẵn sàng
        </AppText>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton
          variant="secondary"
          size="sm"
          style={{ flex: 1 }}
          loading={loadingPreview}
          disabled={isOffline}
          icon={playing ? <Pause size={15} color={colors.text} /> : <Play size={15} color={colors.accentInk} />}
          onPress={onTogglePreview}
        >
          {playing ? "Tạm dừng" : "Nghe"}
        </TouchButton>
        <TouchButton
          size="sm"
          style={{ flex: 1 }}
          disabled={busy || !hubId || isOffline}
          icon={playedOnHub ? <Check size={15} color={colors.onAccent} /> : <Volume2 size={15} color={colors.onAccent} />}
          onPress={onPlayOnHub}
        >
          {playedOnHub ? "Đã phát" : "Phát Hub"}
        </TouchButton>
      </View>
    </SurfaceCard>
  );
}
