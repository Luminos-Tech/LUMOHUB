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
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <AppText variant="label" color={colors.accentInk} style={{ flexShrink: 1 }}>
            Bản thu mới (chưa lưu lên Hub)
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
          {playing ? "Tạm dừng nghe thử" : "Nghe thử bản vừa thu"}
        </TouchButton>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchButton
            style={{ flex: 1 }}
            loading={busy}
            disabled={isOffline}
            icon={<Check size={16} color={colors.onAccent} />}
            onPress={onUploadDraft}
          >
            Lưu & Đồng bộ
          </TouchButton>
          <TouchButton
            variant="secondary"
            style={{ flex: 1 }}
            disabled={busy}
            icon={<RotateCcw size={15} color={colors.textSecondary} />}
            onPress={onDiscardDraft}
          >
            Bỏ nháp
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
          Sẵn sàng trên Hub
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
          {playing ? "Tạm dừng" : "Nghe bản lưu"}
        </TouchButton>
        <TouchButton
          size="sm"
          style={{ flex: 1 }}
          disabled={busy || !hubId || isOffline}
          icon={<Volume2 size={15} color={colors.onAccent} />}
          onPress={onPlayOnHub}
        >
          Phát lên Hub
        </TouchButton>
      </View>
    </SurfaceCard>
  );
}
