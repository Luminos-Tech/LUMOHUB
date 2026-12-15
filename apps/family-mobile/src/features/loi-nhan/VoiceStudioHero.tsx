import React from "react";
import { Linking, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Phone } from "lucide-react-native";
import { LUMO_RADIUS, sanitizeTelHref, type ElderRead, type VoiceRead } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatDurationSec } from "@/lib/format";
import { useHubHeroTone } from "@/lib/use-hub-hero-tone";

interface VoiceStudioHeroProps {
  voices: VoiceRead[];
  callableElder?: ElderRead;
}

export function VoiceStudioHero({
  voices,
  callableElder,
}: VoiceStudioHeroProps) {
  const router = useRouter();
  const { colors } = useLumoTheme();
  const heroTone = useHubHeroTone();
  const count = voices.length;
  const totalMs = voices.reduce((acc, v) => acc + v.duration_ms, 0);
  const callHref = callableElder?.phone?.trim() ? sanitizeTelHref(callableElder.phone.trim()) : null;
  const callLabel = callableElder ? `Gọi ${callableElder.display_name}` : "Gọi Ba Mẹ";
  const summaryText =
    count > 0
      ? `${count} bản thu · Tổng ${formatDurationSec(totalMs)}`
      : "Chưa có bản thu · Tối đa 30 giây";

  return (
    <SurfaceCard heroDark ambientTone={heroTone} style={{ padding: 14 }}>
      <HeroWaveBg />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="h1" color={colors.heroText}>Lời nhắn</AppText>
          <AppText variant="caption" color={colors.heroTextSecondary} style={{ fontVariant: ["tabular-nums"] }}>
            {summaryText}
          </AppText>
        </View>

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
            flexShrink: 0,
          }}
        >
          <Phone size={15} color={colors.heroSafe} />
          <AppText variant="label" color={colors.heroText} numberOfLines={1} style={{ fontSize: 13 }}>
            {callLabel}
          </AppText>
        </Pressable>
      </View>
    </SurfaceCard>
  );
}

