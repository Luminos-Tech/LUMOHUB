import React from "react";
import { View } from "react-native";
import { CheckCircle2, Cpu, QrCode, Users, Watch } from "lucide-react-native";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

interface PairingStatusBannerProps {
  hasHub: boolean;
  bandsCount: number;
}

const STEPS = [
  { num: "1", label: "Quét mã QR", icon: QrCode },
  { num: "2", label: "Xác nhận", icon: CheckCircle2 },
  { num: "3", label: "Gán Ba / Mẹ", icon: Users },
] as const;

export function PairingStatusBanner({
  hasHub,
  bandsCount,
}: PairingStatusBannerProps) {
  const { colors } = useLumoTheme();

  return (
    <View style={{ gap: 12, paddingVertical: 2 }}>
      <View style={{ gap: 4 }}>
        <AppText variant="h1" color={colors.text}>Ghép nối LUMO Hub &amp; Band</AppText>
        <AppText variant="secondary" color={colors.textSecondary}>
          Quét tem QR dưới đáy Hub hoặc mặt sau hộp Band.
        </AppText>
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 10 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Cpu size={15} color={colors.accentInk} />
            <AppText variant="caption" color={colors.text} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
              {hasHub ? "1 Hub" : "Chưa ghép Hub"}
            </AppText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Watch size={15} color={colors.powerInk} />
            <AppText variant="caption" color={colors.text} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontVariant: ["tabular-nums"] }}>
              LUMO Band: {bandsCount}/2
            </AppText>
          </View>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {STEPS.map((st) => (
            <View key={st.num} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <AppText variant="caption" color={colors.accentInk} style={{ fontFamily: "Manrope_700Bold" }}>
                {`${st.num}.`}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
                {st.label}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

