import React from "react";
import { View } from "react-native";
import { Home } from "lucide-react-native";
import { type HubOverview, isHubHeartbeatStale, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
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
    <View style={{ gap: 12, paddingVertical: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: colors.accentSoft,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Home size={20} color={colors.accentInk} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Ngôi nhà
          </AppText>
          <AppText variant="h2" color={colors.text} numberOfLines={2}>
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
          borderTopColor: colors.border,
          paddingTop: 10,
          flexDirection: "row",
          gap: 10,
        }}
      >
        {stats.map((item) => (
          <View key={item.label} style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {item.label}
            </AppText>
            <AppText variant="label" color={colors.text} style={{ fontVariant: ["tabular-nums"] }} numberOfLines={1}>
              {item.value}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}
