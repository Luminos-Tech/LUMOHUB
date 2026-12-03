import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { type HubOverview, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";
import { wifiSignalLabelVi } from "@/lib/format";

interface HubTechAccordionProps {
  hub: HubOverview;
  busy: boolean;
  onUnclaim: () => Promise<void>;
}

export function HubTechAccordion({ hub, busy, onUnclaim }: HubTechAccordionProps) {
  const { colors } = useLumoTheme();
  const [showTech, setShowTech] = useState(false);
  const [confirmUnclaim, setConfirmUnclaim] = useState(false);

  return (
    <SurfaceCard elevated style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => setShowTech((v) => !v)}
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 36 }}
      >
        <AppText variant="label" color={colors.textSecondary} style={{ flex: 1 }}>
          Thông số kỹ thuật & Nâng cao
        </AppText>
        <ChevronDown
          size={16}
          color={colors.textMuted}
          style={{ flexShrink: 0, transform: [{ rotate: showTech ? "180deg" : "0deg" }] }}
        />
      </Pressable>

      {showTech ? (
        <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <AppText variant="caption" color={colors.textMuted}>Mã thiết bị</AppText>
            <AppText variant="caption">{hub.serial_code}</AppText>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <AppText variant="caption" color={colors.textMuted}>Phần mềm</AppText>
            <AppText variant="caption">{hub.firmware_version || "Chưa rõ"}</AppText>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <AppText variant="caption" color={colors.textMuted}>Mạng</AppText>
            <AppText variant="caption">{wifiSignalLabelVi(hub.connection_type, hub.rssi_dbm)}</AppText>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <AppText variant="caption" color={colors.textMuted}>Tín hiệu</AppText>
            <AppText variant="caption">{typeof hub.rssi_dbm === "number" ? `${hub.rssi_dbm} dBm` : "--"}</AppText>
          </View>
          {!confirmUnclaim ? (
            <TouchButton variant="ghost" disabled={busy} onPress={() => setConfirmUnclaim(true)}>
              <AppText variant="label" color={colors.dangerInk}>Gỡ liên kết Hub</AppText>
            </TouchButton>
          ) : (
            <View
              style={{
                borderRadius: LUMO_RADIUS.subcard,
                backgroundColor: colors.dangerSoft,
                padding: 12,
                gap: 8,
                marginTop: 4,
              }}
            >
              <AppText variant="label" color={colors.dangerInk}>Chắc chắn gỡ Hub khỏi nhà?</AppText>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchButton variant="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => setConfirmUnclaim(false)}>
                  Hủy
                </TouchButton>
                <TouchButton variant="danger" style={{ flex: 1 }} loading={busy} onPress={() => void onUnclaim()}>
                  Gỡ Hub
                </TouchButton>
              </View>
            </View>
          )}
        </View>
      ) : null}
    </SurfaceCard>
  );
}