import React from "react";
import { Linking, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import Svg, { Circle } from "react-native-svg";
import { CheckCircle2, Mic, Phone } from "lucide-react-native";
import { LUMO_RADIUS, sanitizeTelHref, type ElderRead, type VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDurationSec } from "@/lib/format";

interface VoiceStudioHeroProps {
  voices: VoiceRead[];
  hubOnline: boolean;
  hasHub: boolean;
  callableElder?: ElderRead;
  onQuickRecordNext: () => void;
}

const RADIUS = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function VoiceStudioHero({
  voices,
  hubOnline,
  hasHub,
  callableElder,
  onQuickRecordNext,
}: VoiceStudioHeroProps) {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const count = voices.length;
  const totalMs = voices.reduce((acc, v) => acc + v.duration_ms, 0);
  const syncedCount = voices.filter((v) => Boolean(v.synced_to_hub_at)).length;
  const progressPct = Math.min(100, (count / 4) * 100);
  const dashOffset = CIRCUMFERENCE * (1 - progressPct / 100);
  const callHref = callableElder?.phone?.trim() ? sanitizeTelHref(callableElder.phone.trim()) : null;
  const callLabel = callableElder ? `Gọi ${callableElder.display_name}` : "Gọi Ba Mẹ";

  const ringColor =
    count === 4 ? colors.heroSafe : count > 0 ? colors.heroAccent : colors.heroTextSecondary;

  return (
    <SurfaceCard
      heroDark
      ambientTone={hubOnline ? "safe" : hasHub ? "offline" : "accent"}
      style={{ padding: 14, gap: 8 }}
    >
      <HeroWaveBg />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <StatusBadge
            tone={hubOnline ? "safe" : "offline"}
            label={
              hubOnline
                ? "Hub trực tuyến"
                : hasHub
                  ? "Hub ngoại tuyến"
                  : "Chưa ghép Hub"
            }
          />
          <AppText variant="h1" color={colors.heroText}>Lời nhắn gia đình</AppText>
          <AppText variant="caption" color={colors.heroTextSecondary} style={{ fontVariant: ["tabular-nums"] }}>
            Tối đa 30s/mục · Tổng {formatDurationSec(totalMs)}
          </AppText>
        </View>

        <View
          accessibilityRole="progressbar"
          accessibilityLabel={`Tiến độ 4 lời nhắn gia đình: ${count} trên 4`}
          accessibilityValue={{ min: 0, max: 4, now: count }}
          style={{ width: 58, height: 58, flexShrink: 0, alignItems: "center", justifyContent: "center" }}
        >
          <Svg width={58} height={58} viewBox="0 0 60 60">
            <Circle cx={30} cy={30} r={RADIUS} fill="none" stroke={colors.heroTrack} strokeWidth={5.5} />
            <Circle
              cx={30}
              cy={30}
              r={RADIUS}
              rotation={-90}
              originX={30}
              originY={30}
              fill="none"
              stroke={ringColor}
              strokeOpacity={count === 0 ? 0.45 : 1}
              strokeWidth={5.5}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </Svg>
          <View style={{ position: "absolute", maxWidth: 42, alignItems: "center", justifyContent: "center" }}>
            <AppText
              variant="num"
              color={colors.heroText}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              numberOfLines={1}
              style={{ fontSize: 13, lineHeight: 16, textAlign: "center" }}
            >
              {count}/4
            </AppText>
          </View>
        </View>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <TouchButton
          variant="warm"
          size="sm"
          icon={
            count < 4 ? (
              <Mic size={15} color={colors.warmPopInk} />
            ) : (
              <CheckCircle2 size={15} color={colors.warmPopInk} />
            )
          }
          onPress={onQuickRecordNext}
        >
          {count < 4
            ? count === 0
              ? "Thu lời nhắn"
              : "Thu tiếp"
            : "Nghe lại"}
        </TouchButton>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (callHref) {
              void Linking.openURL(callHref);
            } else {
              router.push("/(tabs)/gia-dinh");
            }
          }}
          style={{
            minHeight: 38,
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: colors.heroTray,
            paddingHorizontal: 14,
            paddingVertical: 8,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Phone size={15} color={colors.heroSafe} />
          <AppText variant="label" color={colors.heroText} numberOfLines={1} style={{ fontSize: 13 }}>
            {callLabel}
          </AppText>
        </Pressable>

        {count > 0 ? (
          <AppText variant="caption" color={colors.heroTextSecondary} style={{ fontVariant: ["tabular-nums"], flexShrink: 1 }}>
            Đồng bộ {syncedCount}/{count}
          </AppText>
        ) : null}
      </View>
    </SurfaceCard>
  );
}
