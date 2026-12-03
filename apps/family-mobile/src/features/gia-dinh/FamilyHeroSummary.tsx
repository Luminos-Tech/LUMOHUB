import React from "react";
import { View } from "react-native";
import { Home } from "lucide-react-native";
import { type HubOverview, isHubHeartbeatStale, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatTimeHHMM } from "@/lib/format";
import { useNowTick } from "@/lib/use-now-tick";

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
  const nowMs = useNowTick();
  const hubOnline = hub ? hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at, nowMs) : false;

  const stats = [
    { label: "Ba Mẹ", value: `${eldersCount}` },
    { label: "LUMO Band", value: `${bandsCount}/2` },
    { label: "Tín hiệu Hub", value: hub ? formatTimeHHMM(hub.last_heartbeat_at, timezone) : "--:--" },
  ];

  return (
    <SurfaceCard heroDark ambientTone={!hub ? "accent" : hubOnline ? "safe" : "offline"} style={{ gap: 12 }}>
      <HeroWaveBg />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: colors.heroTray,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Home size={20} color={colors.heroAccent} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="caption" color={colors.heroTextSecondary}>
            Ngôi nhà
          </AppText>
          <AppText variant="h2" color={colors.heroText} numberOfLines={2}>
            {householdName}
          </AppText>
        </View>
        <StatusBadge
          tone={hub ? (hubOnline ? "safe" : "offline") : "offline"}
          label={hub ? (hubOnline ? "Trực tuyến" : "Ngoại tuyến") : "Chưa có Hub"}
        />
      </View>

      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.heroTrack,
          paddingTop: 10,
          flexDirection: "row",
          gap: 10,
        }}
      >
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
    </SurfaceCard>
  );
}
