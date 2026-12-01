import React from "react";
import { Image, View } from "react-native";
import { RefreshCw } from "lucide-react-native";
import { type BandOverview, LUMO_RADIUS, type WearMode } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { BatteryRingBadge } from "@/features/binh-an/BatteryRingBadge";
import { wearModeLabelVi } from "@/lib/format";

interface BandCompanionCardProps {
  band: BandOverview;
  busy: boolean;
  showDivider?: boolean;
  onToggleWearMode: (bandId: number, current: WearMode) => void;
  onManageBands: () => void;
}

export function BandCompanionCard({
  band,
  busy,
  showDivider = false,
  onToggleWearMode,
  onManageBands,
}: BandCompanionCardProps) {
  const { colors } = useLumoTheme();
  const lowBatt = band.battery_pct !== null && band.battery_pct < 20;
  const tone =
    band.safety_status === "battery_low" || lowBatt
      ? "warn"
      : band.is_ble_connected
        ? "safe"
        : "offline";
  const badgeText =
    band.safety_status === "battery_low" || lowBatt
      ? "Pin yếu"
      : band.is_ble_connected
        ? "Đang kết nối"
        : "Chưa thấy tín hiệu";
  const img =
    band.wear_mode === "chest_pendant"
      ? require("../../../assets/images/band-pendant.webp")
      : require("../../../assets/images/band-wrist.webp");
  const nextLabel = band.wear_mode === "chest_pendant" ? "Đổi đeo tay" : "Đổi đeo cổ";

  return (
    <View
      style={{
        gap: 10,
        paddingTop: showDivider ? 12 : 0,
        borderTopWidth: showDivider ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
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
          <AppText variant="label" numberOfLines={1}>{band.elder_name}</AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {wearModeLabelVi(band.wear_mode)}
          </AppText>
        </View>
        <BatteryRingBadge pct={band.battery_pct} size={44} />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <StatusBadge tone={tone} label={badgeText} />
        <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"], flexShrink: 1 }}>
          {band.steps_today.toLocaleString("vi-VN")} bước · {band.activity_minutes_today} phút vận động
        </AppText>
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchButton
          variant="secondary"
          size="sm"
          style={{ flex: 1 }}
          disabled={busy}
          loading={busy}
          icon={<RefreshCw size={14} color={colors.accentInk} />}
          onPress={() => onToggleWearMode(band.id, band.wear_mode)}
        >
          {nextLabel}
        </TouchButton>
        <TouchButton variant="secondary" size="sm" style={{ flex: 1 }} onPress={onManageBands}>
          Gán Ba / Mẹ
        </TouchButton>
      </View>
    </View>
  );
}
