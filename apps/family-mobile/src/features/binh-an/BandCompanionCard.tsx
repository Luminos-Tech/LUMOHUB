import React from "react";
import { Image, View } from "react-native";
import { RefreshCw } from "lucide-react-native";
import { type BandOverview, LUMO_RADIUS, type WearMode } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { BatteryRingBadge } from "@/features/binh-an/BatteryRingBadge";
import { wearModeLabelVi } from "@/lib/format";

interface BandCompanionCardProps {
  band: BandOverview;
  busy: boolean;
  onToggleWearMode: (bandId: number, current: WearMode) => void;
  onManageBands: () => void;
}

export function BandCompanionCard({
  band,
  busy,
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
  const nextLabel = band.wear_mode === "chest_pendant" ? "Đổi sang Band đeo tay" : "Đổi sang Band đeo cổ";

  return (
    <SurfaceCard elevated style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Image
          source={img}
          accessibilityLabel={`LUMO Band của ${band.elder_name}`}
          style={{
            width: 48,
            height: 48,
            borderRadius: LUMO_RADIUS.subcard,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
          }}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" numberOfLines={1}>{band.elder_name}</AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {wearModeLabelVi(band.wear_mode)}
          </AppText>
        </View>
        <BatteryRingBadge pct={band.battery_pct} size={44} />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        <StatusBadge tone={tone} label={badgeText} />
        <View style={{ borderRadius: LUMO_RADIUS.button, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 3 }}>
          <AppText variant="caption" color={colors.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
            {band.steps_today.toLocaleString("vi-VN")} bước · {band.activity_minutes_today} phút vận động
          </AppText>
        </View>
      </View>

      <View style={{ flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
        <TouchButton
          variant="secondary"
          size="sm"
          style={{ flex: 1, minHeight: 40 }}
          disabled={busy}
          loading={busy}
          icon={<RefreshCw size={14} color={colors.accentInk} />}
          onPress={() => onToggleWearMode(band.id, band.wear_mode)}
        >
          {nextLabel}
        </TouchButton>
        <TouchButton variant="ghost" size="sm" style={{ flex: 1, minHeight: 40 }} onPress={onManageBands}>
          Gán người đeo
        </TouchButton>
      </View>
    </SurfaceCard>
  );
}
