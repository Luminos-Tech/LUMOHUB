import React from "react";
import { View } from "react-native";
import { ChevronRight, Mic, Volume2 } from "lucide-react-native";
import { type VoiceRead, type VoiceSlotMeta } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDurationSec } from "@/lib/format";

interface VoiceSlotCardProps {
  slot: VoiceSlotMeta;
  voice: VoiceRead | undefined;
  isOffline: boolean;
  onOpenSheet: () => void;
}

export function VoiceSlotCard({
  slot,
  voice,
  isOffline,
  onOpenSheet,
}: VoiceSlotCardProps) {
  const { colors } = useLumoTheme();
  const syncTone = !voice ? "offline" : voice.synced_to_hub_at ? "safe" : "warn";
  const syncLabel = !voice ? "Chưa thu" : voice.synced_to_hub_at ? "Đã lưu trên Hub" : "Đang đồng bộ";

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <AppText variant="caption" color={colors.textMuted} style={{ fontFamily: "BeVietnamPro_700Bold" }}>
            Mục {slot.order}
          </AppText>
          <AppText variant="h2">{slot.label}</AppText>
          <AppText variant="secondary">{slot.hint}</AppText>
        </View>
        <StatusBadge tone={syncTone} label={syncLabel} />
      </View>

      {voice ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 2 }}>
          <AppText variant="num" color={colors.textSecondary}>
            Thời lượng: {formatDurationSec(voice.duration_ms)}
          </AppText>
          <AppText variant="caption" color={colors.textMuted}>
            Sẵn sàng trên Hub
          </AppText>
        </View>
      ) : (
        <View style={{ borderLeftWidth: 2, borderLeftColor: colors.accentInk, paddingLeft: 10, paddingVertical: 2 }}>
          <AppText variant="caption" color={colors.textSecondary} style={{ fontStyle: "italic" }}>
            Gợi ý: &ldquo;{slot.samplePhrase}&rdquo;
          </AppText>
        </View>
      )}

      <TouchButton
        variant={voice ? "secondary" : "primary"}
        disabled={isOffline && !voice}
        icon={voice ? <Volume2 size={16} color={colors.accentInk} /> : <Mic size={16} color={colors.onAccent} />}
        onPress={onOpenSheet}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <AppText variant="label" color={voice ? colors.accentInk : colors.onAccent}>
            {voice ? "Nghe thử & Chỉnh sửa" : "Mở Studio thu âm"}
          </AppText>
          <ChevronRight size={15} color={voice ? colors.accentInk : colors.onAccent} />
        </View>
      </TouchButton>
    </SurfaceCard>
  );
}
