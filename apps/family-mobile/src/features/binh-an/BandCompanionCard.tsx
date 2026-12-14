import React from "react";
import { Image, Pressable, View } from "react-native";
import { type BandOverview, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { BatteryRingBadge } from "@/features/binh-an/BatteryRingBadge";
import { wearModeLabelVi } from "@/lib/format";

interface BandCompanionCardProps {
  band: BandOverview;
  showDivider?: boolean;
  onManageBands: () => void;
}

export function BandCompanionCard({
  band,
  showDivider = false,
  onManageBands,
}: BandCompanionCardProps) {
  const { colors } = useLumoTheme();
  const lowBatt = band.battery_pct !== null && band.battery_pct < 20;
  const dotColor = lowBatt
    ? colors.warnInk
    : band.is_ble_connected
      ? colors.safeInk
      : colors.offline;
  const img =
    band.wear_mode === "chest_pendant"
      ? require("../../../assets/images/band-pendant.webp")
      : require("../../../assets/images/band-wrist.webp");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Cài đặt LUMO Band của ${band.elder_name}`}
      onPress={onManageBands}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingTop: showDivider ? 12 : 0,
        borderTopWidth: showDivider ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <Image
        source={img}
        accessibilityLabel={`LUMO Band của ${band.elder_name}`}
        style={{
          width: 48,
          height: 48,
          borderRadius: LUMO_RADIUS.subcard,
          backgroundColor: colors.bgMuted,
          flexShrink: 0,
        }}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />
          <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
            {band.elder_name}
          </AppText>
        </View>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>
          {wearModeLabelVi(band.wear_mode)} · {band.steps_today.toLocaleString("vi-VN")} bước
          {lowBatt ? " · Pin yếu" : ""}
        </AppText>
      </View>
      <BatteryRingBadge pct={band.battery_pct} size={44} />
    </Pressable>
  );
}

