import React from "react";
import { View } from "react-native";
import { Home } from "lucide-react-native";
import type { HubOverview } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatTimeHHMM } from "@lumohub/family-shared";
import { useHubHeroTone } from "@/lib/use-hub-hero-tone";

interface FamilyHeroSummaryProps {
  householdName: string;
  hub: HubOverview | null;
  bandsCount: number;
  eldersCount: number;
  timezone: string;
}

export function FamilyHeroSummary({
  householdName,
  hub,
  bandsCount,
  eldersCount,
  timezone,
}: FamilyHeroSummaryProps) {
  const { colors } = useLumoTheme();
  const heroTone = useHubHeroTone();

  const stats = [
    { label: "Ba Mẹ", value: `${eldersCount}` },
    { label: "LUMO Band", value: `${bandsCount}/2` },
    { label: "Tín hiệu Hub", value: hub ? formatTimeHHMM(hub.last_heartbeat_at, timezone) : "--:--" },
  ];

  return (
    <SurfaceCard heroDark ambientTone={heroTone} style={{ padding: 14 }}>
      <HeroWaveBg />
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Home size={20} color={colors.heroAccent} style={{ flexShrink: 0 }} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="caption" color={colors.heroTextSecondary}>
              Ngôi nhà
            </AppText>
            <AppText variant="h2" color={colors.heroText} numberOfLines={2}>
              {householdName}
            </AppText>
          </View>
        </View>

        <View style={{ height: 1, backgroundColor: colors.heroText, opacity: 0.16 }} />

        <View style={{ flexDirection: "row", gap: 10 }}>
          {stats.map((item) => (
            <View key={item.label} style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <AppText variant="caption" color={colors.heroTextSecondary} numberOfLines={1}>
                {item.label}
              </AppText>
              <AppText variant="label" color={colors.heroText} style={{ fontVariant: ["tabular-nums"] }} numberOfLines={1}>
                {item.value}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </SurfaceCard>
  );
}

