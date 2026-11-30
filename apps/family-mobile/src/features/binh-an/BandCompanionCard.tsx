import React from "react";
import { Image, View } from "react-native";
import { RefreshCw } from "lucide-react-native";
import { type BandOverview, LUMO_COLORS, LUMO_RADIUS, type WearMode } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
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
        ? "BLE kết nối tốt"
        : "Chưa thấy BLE";
  const img =
    band.wear_mode === "chest_pendant"
      ? require("../../../assets/images/band-pendant.webp")
      : require("../../../assets/images/band-wrist.webp");
  const nextLabel = band.wear_mode === "chest_pendant" ? "Đổi sang Vòng tay" : "Đổi sang Đeo cổ";

  return (
    <SurfaceCard elevated style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Image
          source={img}
          accessibilityLabel={`LUMO Band v2 của ${band.elder_name}`}
          style={{
            width: 48,
            height: 48,
            borderRadius: LUMO_RADIUS.subcard,
            borderWidth: 1,
            borderColor: LUMO_COLORS.border,
            backgroundColor: LUMO_COLORS.surface,
          }}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" numberOfLines={1}>{band.elder_name}</AppText>
          <AppText variant="caption" color={LUMO_COLORS.textSecondary} numberOfLines={1}>
            Khe {band.slot_index} · {wearModeLabelVi(band.wear_mode)}
          </AppText>
        </View>
        <BatteryRingBadge pct={band.battery_pct} size={44} />
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        <StatusBadge tone={tone} label={badgeText} />
        <View style={{ borderRadius: LUMO_RADIUS.button, borderWidth: 1, borderColor: LUMO_COLORS.border, backgroundColor: LUMO_COLORS.surface, paddingHorizontal: 8, paddingVertical: 3 }}>
          <AppText variant="caption" color={LUMO_COLORS.textSecondary} style={{ fontVariant: ["tabular-nums"] }}>
            {band.steps_today.toLocaleString("vi-VN")} bước · {band.activity_minutes_today} phút
          </AppText>
        </View>
      </View>

      <View
        style={{
          flexDirection: "row",
          gap: 8,
          borderTopWidth: 1,
          borderTopColor: LUMO_COLORS.border,
          paddingTop: 10,
        }}
      >
        <TouchButton
          variant="secondary"
          size="sm"
          style={{ flex: 1, minHeight: 40 }}
          disabled={busy}
          loading={busy}
          icon={<RefreshCw size={14} color={LUMO_COLORS.accent} />}
          onPress={() => onToggleWearMode(band.id, band.wear_mode)}
        >
          {nextLabel}
        </TouchButton>
        <TouchButton
          variant="ghost"
          size="sm"
          style={{ flex: 1, minHeight: 40 }}
          onPress={onManageBands}
        >
          Gán người đeo
        </TouchButton>
      </View>
    </SurfaceCard>
  );
}
