import React from "react";
import { Pressable, View } from "react-native";
import type { BandOverview } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { DeviceAvatarBadge, type DevicePresenceStatus } from "@/components/ui/DeviceAvatarBadge";
import { useLumoTheme } from "@/context/ThemeContext";
import { BatteryRingBadge } from "@/features/binh-an/BatteryRingBadge";
import { formatOfflineElapsedVi, wearModeLabelVi } from "@/lib/format";

interface BandCompanionCardProps {
  band: BandOverview;
  hubOnline: boolean;
  hubLastHeartbeatAt?: string | null;
  activeIncidentType?: string | null;
  nowMs: number;
  showDivider?: boolean;
  onManageBands: () => void;
}

const BAND_INCIDENT_TYPES = new Set([
  "critical_fall",
  "soft_fall",
  "sos_button",
  "band_battery_low",
]);

export function BandCompanionCard({
  band,
  hubOnline,
  hubLastHeartbeatAt,
  activeIncidentType,
  nowMs,
  showDivider = false,
  onManageBands,
}: BandCompanionCardProps) {
  const { colors } = useLumoTheme();
  const lowBatt = band.battery_pct !== null && band.battery_pct < 20;
  const img =
    band.wear_mode === "chest_pendant"
      ? require("../../../assets/images/band-pendant.webp")
      : require("../../../assets/images/band-wrist.webp");

  const hasAlert =
    band.safety_status === "battery_low" ||
    lowBatt ||
    BAND_INCIDENT_TYPES.has(activeIncidentType ?? "");

  const presence: DevicePresenceStatus = hasAlert
    ? "alert"
    : hubOnline && band.is_ble_connected
      ? "online"
      : "offline";

  const offlineLabel =
    presence === "offline" && !hubOnline
      ? formatOfflineElapsedVi(hubLastHeartbeatAt, nowMs)
      : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Cài đặt LUMO Band của ${band.elder_name}`}
      onPress={onManageBands}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingTop: showDivider ? 12 : 0,
        borderTopWidth: showDivider ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <DeviceAvatarBadge
        source={img}
        accessibilityLabel={`LUMO Band của ${band.elder_name}`}
        status={presence}
        offlineLabel={offlineLabel}
        dimmed={presence === "offline"}
        size={64}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <AppText variant="label" numberOfLines={1}>
          {band.elder_name}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>
          {wearModeLabelVi(band.wear_mode)} · {band.steps_today.toLocaleString("vi-VN")} bước
          {lowBatt ? " · Pin yếu" : ""}
        </AppText>
      </View>
      <BatteryRingBadge pct={band.battery_pct} size={44} />
    </Pressable>
  );
}

