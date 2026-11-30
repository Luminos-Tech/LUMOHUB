import React from "react";
import { View } from "react-native";
import { Activity, BatteryLow, Watch } from "lucide-react-native";
import { type BandOverview, LUMO_COLORS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { describeActivityTrendVi, wearModeLabelVi } from "@/lib/format";

interface BandsSummaryCardProps {
  bands: BandOverview[];
}

export function BandsSummaryCard({ bands }: BandsSummaryCardProps) {
  if (bands.length === 0) {
    return (
      <SurfaceCard style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Watch size={18} color={LUMO_COLORS.accent} />
          <AppText variant="h2">Vòng đeo LUMO Band v2</AppText>
        </View>
        <AppText variant="secondary">
          Chưa ghép nối vòng đeo nào. Chạm mục Thiết bị để quét mã QR trên vòng đeo cho ba mẹ (tối đa 2 vòng).
        </AppText>
      </SurfaceCard>
    );
  }

  return (
    <SurfaceCard style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Activity size={18} color={LUMO_COLORS.accent} />
          <AppText variant="h2">Nhịp vận động & Vòng đeo ({bands.length}/2)</AppText>
        </View>
        <AppText variant="caption">Tham khảo theo thói quen</AppText>
      </View>

      <View style={{ gap: 10 }}>
        {bands.map((band) => {
          const lowBattery = band.battery_pct !== null && band.battery_pct < 20;
          const tone =
            band.safety_status === "disconnected" || !band.is_ble_connected
              ? "offline"
              : band.safety_status === "battery_low" || lowBattery
                ? "warn"
                : "safe";
          const label =
            !band.is_ble_connected
              ? "Chưa kết nối BLE"
              : lowBattery
                ? `Pin yếu ${band.battery_pct}%`
                : "Bình thường";

          return (
            <SurfaceCard key={band.id} elevated style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="label">
                    Khe {band.slot_index} · {band.elder_name} ({wearModeLabelVi(band.wear_mode)})
                  </AppText>
                </View>
                <StatusBadge tone={tone} label={label} />
              </View>

              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
                <AppText variant="num" color={LUMO_COLORS.textSecondary}>
                  {band.steps_today.toLocaleString("vi-VN")} bước
                </AppText>
                <AppText variant="num" color={LUMO_COLORS.textSecondary}>
                  {band.activity_minutes_today} phút vận động
                </AppText>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {lowBattery ? <BatteryLow size={15} color={LUMO_COLORS.warn} /> : null}
                  <AppText variant="num" color={lowBattery ? LUMO_COLORS.warn : LUMO_COLORS.textSecondary}>
                    Pin {band.battery_pct ?? "--"}%
                  </AppText>
                </View>
              </View>

              <AppText variant="caption">
                {describeActivityTrendVi(band.activity_minutes_today, band.steps_today)}
              </AppText>
            </SurfaceCard>
          );
        })}
      </View>
    </SurfaceCard>
  );
}
