import React from "react";
import { View } from "react-native";
import { Home } from "lucide-react-native";
import { type HubOverview, isHubHeartbeatStale, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";
import { formatTimeHHMM, wifiSignalLabelVi } from "@/lib/format";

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
  const hubOnline = hub ? hub.is_online && !isHubHeartbeatStale(hub.last_heartbeat_at) : false;

  const stats = [
    { label: "Hồ sơ Ba Mẹ", value: `${eldersCount} người` },
    { label: "LUMO Band", value: `${bandsCount}/2` },
    { label: "Tín hiệu Hub", value: hub ? formatTimeHHMM(hub.last_heartbeat_at, timezone) : "--:--" },
  ];

  return (
    <SurfaceCard ambient style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: LUMO_RADIUS.subcard,
            backgroundColor: colors.accentSoft,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Home size={20} color={colors.accentInk} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Ngôi nhà đang theo dõi
          </AppText>
          <AppText variant="h2" numberOfLines={2}>
            {householdName}
          </AppText>
        </View>
        <StatusBadge
          tone={hub ? (hubOnline ? "safe" : "offline") : "offline"}
          label={hub ? (hubOnline ? "Trực tuyến" : "Ngoại tuyến") : "Chưa có Hub"}
        />
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        {stats.map((item) => (
          <View
            key={item.label}
            style={{
              flex: 1,
              minWidth: 0,
              borderRadius: LUMO_RADIUS.subcard,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surfaceElevated,
              paddingHorizontal: 10,
              paddingVertical: 10,
              gap: 3,
            }}
          >
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {item.label}
            </AppText>
            <AppText variant="label" style={{ fontVariant: ["tabular-nums"] }} numberOfLines={1}>
              {item.value}
            </AppText>
          </View>
        ))}
      </View>

      {hub ? (
        <AppText variant="caption" color={colors.textSecondary}>
          Kết nối hiện tại: {wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)} · Phần mềm {hub.firmware_version || "mặc định"}
        </AppText>
      ) : (
        <AppText variant="caption" color={colors.textSecondary}>
          Chuyển sang tab Quét mã để ghép nối LUMO Hub cho gia đình.
        </AppText>
      )}
    </SurfaceCard>
  );
}