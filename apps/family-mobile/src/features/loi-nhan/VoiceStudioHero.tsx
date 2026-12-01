import React from "react";
import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { CheckCircle2, Mic, Radio } from "lucide-react-native";
import { LUMO_RADIUS, type VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDurationSec } from "@/lib/format";

interface VoiceStudioHeroProps {
  voices: VoiceRead[];
  hubOnline: boolean;
  hasHub: boolean;
  onQuickRecordNext: () => void;
}

const RADIUS = 32;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function VoiceStudioHero({
  voices,
  hubOnline,
  hasHub,
  onQuickRecordNext,
}: VoiceStudioHeroProps) {
  const { colors } = useLumoTheme();
  const count = voices.length;
  const totalMs = voices.reduce((acc, v) => acc + v.duration_ms, 0);
  const syncedCount = voices.filter((v) => Boolean(v.synced_to_hub_at)).length;
  const progressPct = Math.min(100, (count / 4) * 100);
  const dashOffset = CIRCUMFERENCE * (1 - progressPct / 100);

  const ringColor =
    count === 4 ? colors.safeInk : count > 0 ? colors.accentInk : colors.offline;

  return (
    <SurfaceCard ambient style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <StatusBadge
              tone={hubOnline ? "safe" : hasHub ? "warn" : "offline"}
              label={
                hubOnline
                  ? "LUMO Hub sẵn sàng phát"
                  : hasHub
                    ? "Tự đồng bộ khi Hub có mạng"
                    : "Chưa ghép LUMO Hub"
              }
            />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Radio size={14} color={colors.accentInk} />
              <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
                Tổng thời lượng {formatDurationSec(totalMs)}
              </AppText>
            </View>
          </View>

          <AppText variant="hero">Studio Lời Nhắn Gia Đình</AppText>
        </View>

        <View
          accessibilityRole="progressbar"
          accessibilityLabel={`Tiến độ 4 lời nhắn gia đình: ${count} trên 4`}
          accessibilityValue={{ min: 0, max: 4, now: count }}
          style={{ width: 74, height: 74, flexShrink: 0, alignItems: "center", justifyContent: "center" }}
        >
          <Svg width={74} height={74} viewBox="0 0 78 78">
            <Circle cx={39} cy={39} r={RADIUS} fill="none" stroke={colors.bgMuted} strokeWidth={7} />
            <Circle
              cx={39}
              cy={39}
              r={RADIUS}
              rotation={-90}
              originX={39}
              originY={39}
              fill="none"
              stroke={ringColor}
              strokeWidth={7}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </Svg>
          <View style={{ position: "absolute", maxWidth: 50, alignItems: "center", justifyContent: "center" }}>
            <AppText
              variant="num"
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              numberOfLines={1}
              style={{ fontSize: 15, lineHeight: 19, textAlign: "center" }}
            >
              {count}/4
            </AppText>
            <AppText variant="caption" color={colors.textMuted} style={{ fontSize: 10, lineHeight: 13 }}>
              bản thu
            </AppText>
          </View>
        </View>
      </View>

      <AppText variant="secondary">
        Thu giọng nói ấm áp của con cháu (tối đa 30 giây) để LUMO Hub tự phát cho ba mẹ theo lịch nhắc hoặc khi chạm nút giữa.
      </AppText>

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, paddingTop: 2 }}>
        <TouchButton
          size="md"
          icon={
            count < 4 ? (
              <Mic size={16} color={colors.onAccent} />
            ) : (
              <CheckCircle2 size={16} color={colors.onAccent} />
            )
          }
          onPress={onQuickRecordNext}
          style={{ borderRadius: LUMO_RADIUS.button }}
        >
          {count < 4
            ? count === 0
              ? "Thu lời nhắn đầu tiên"
              : "Thu mục tiếp theo"
            : "Đã đủ 4 mục · Xem & Sửa"}
        </TouchButton>

        {count > 0 ? (
          <AppText variant="caption" color={colors.textMuted} style={{ fontVariant: ["tabular-nums"], flexShrink: 1 }}>
            Đã đồng bộ {syncedCount}/{count} bản lên Hub
          </AppText>
        ) : null}
      </View>
    </SurfaceCard>
  );
}
