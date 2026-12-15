import React from "react";
import { View } from "react-native";
import { Check, Pause, Play, RotateCcw, Volume2 } from "lucide-react-native";
import type { VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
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
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <AppText variant="label" color={colors.accentInk}>Bản nháp</AppText>
          <AppText variant="num" color={colors.textSecondary} style={{ fontSize: 12.5 }}>
            {formatDurationSec(draft.durationMs)}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <TouchButton
            variant="secondary"
            size="sm"
            icon={playing ? <Pause size={15} color={colors.text} /> : <Play size={15} color={colors.accentInk} />}
            onPress={onTogglePreview}
          >
            {playing ? "Tạm dừng" : "Nghe thử"}
          </TouchButton>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchButton
              variant="secondary"
              size="sm"
              disabled={busy}
              icon={<RotateCcw size={14} color={colors.textSecondary} />}
              onPress={onDiscardDraft}
            >
              Bỏ
            </TouchButton>
            <TouchButton
              size="sm"
              loading={busy}
              disabled={isOffline}
              icon={<Check size={15} color={colors.onAccent} />}
              onPress={onUploadDraft}
            >
              Lưu
            </TouchButton>
          </View>
        </View>
      </View>
    );
  }

  if (!voice) return null;

  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <AppText variant="num" color={colors.textSecondary}>
          {`Bản hiện tại · ${formatDurationSec(voice.duration_ms)}`}
        </AppText>
        <AppText variant="caption" color={colors.safeInk} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
          Sẵn sàng
        </AppText>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
        <TouchButton
          variant="secondary"
          size="sm"
          loading={loadingPreview}
          disabled={isOffline}
          icon={playing ? <Pause size={15} color={colors.text} /> : <Play size={15} color={colors.accentInk} />}
          onPress={onTogglePreview}
        >
          {playing ? "Tạm dừng" : "Nghe"}
        </TouchButton>
        <TouchButton
          size="sm"
          disabled={busy || !hubId || isOffline}
          icon={playedOnHub ? <Check size={15} color={colors.onAccent} /> : <Volume2 size={15} color={colors.onAccent} />}
          onPress={onPlayOnHub}
        >
          {playedOnHub ? "Đã phát" : "Phát Hub"}
        </TouchButton>
      </View>
    </View>
  );
}
