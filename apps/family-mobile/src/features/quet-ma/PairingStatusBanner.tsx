import React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { ArrowRight, CheckCircle2, Cpu, QrCode, Users, Watch } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { HeroWaveBg } from "@/components/ui/HeroWaveBg";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface PairingStatusBannerProps {
  hasHub: boolean;
  hubOnline: boolean;
  bandsCount: number;
}

const STEPS = [
  { num: "1", label: "Quét mã QR", icon: QrCode },
  { num: "2", label: "Xác nhận", icon: CheckCircle2 },
  { num: "3", label: "Gán Ba / Mẹ", icon: Users },
] as const;

export function PairingStatusBanner({
  hasHub,
  hubOnline,
  bandsCount,
}: PairingStatusBannerProps) {
  const router = useRouter();
  const { colors } = useLumoTheme();

  return (
    <SurfaceCard heroDark ambientTone={!hasHub ? "accent" : hubOnline ? "safe" : "offline"} style={{ gap: 12 }}>
      <HeroWaveBg />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flex: 1, minWidth: 190, gap: 4 }}>
          <AppText variant="h1" color={colors.heroText}>Ghép nối LUMO Hub &amp; Band</AppText>
          <AppText variant="secondary" color={colors.heroTextSecondary}>
            Quét tem QR dưới đáy Hub hoặc mặt sau hộp Band.
          </AppText>
        </View>
        <TouchButton
          pill
          variant="warm"
          size="sm"
          style={{ flexShrink: 0 }}
          onPress={() => router.push("/(tabs)/binh-an")}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <AppText variant="label" color={colors.warmPopInk} style={{ fontSize: 13 }}>Về Bình An</AppText>
            <ArrowRight size={14} color={colors.warmPopInk} />
          </View>
        </TouchButton>
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: colors.heroTrack, paddingTop: 10, gap: 10 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Cpu size={15} color={colors.heroAccent} />
            <AppText variant="caption" color={colors.heroText} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
              LUMO Hub
            </AppText>
            <StatusBadge
              tone={!hasHub ? "offline" : hubOnline ? "safe" : "offline"}
              label={!hasHub ? "Chưa ghép" : hubOnline ? "Trực tuyến" : "Ngoại tuyến"}
            />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Watch size={15} color={colors.heroPower} />
            <AppText variant="caption" color={colors.heroText} style={{ fontFamily: "BeVietnamPro_600SemiBold", fontVariant: ["tabular-nums"] }}>
              LUMO Band: {bandsCount}/2
            </AppText>
          </View>
        </View>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {STEPS.map((st) => (
            <View key={st.num} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: LUMO_RADIUS.pill,
                  backgroundColor: colors.heroTray,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AppText variant="caption" color={colors.warmPop} style={{ fontFamily: "Manrope_700Bold", fontSize: 11 }}>
                  {st.num}
                </AppText>
              </View>
              <AppText variant="caption" color={colors.heroTextSecondary} style={{ fontFamily: "BeVietnamPro_600SemiBold" }}>
                {st.label}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </SurfaceCard>
  );
}
