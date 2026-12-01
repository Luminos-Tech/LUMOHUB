import React from "react";
import { Image, Pressable, View } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { useLumoTheme } from "@/context/ThemeContext";

interface QrLocationGuideCardProps {
  guideTab: "hub" | "band";
  setGuideTab: (tab: "hub" | "band") => void;
}

export function QrLocationGuideCard({ guideTab, setGuideTab }: QrLocationGuideCardProps) {
  const { colors } = useLumoTheme();

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <AppText variant="h2" numberOfLines={1} style={{ flex: 1 }}>
          Tìm tem QR ở đâu?
        </AppText>
        <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderRadius: LUMO_RADIUS.button, padding: 3, gap: 2, flexShrink: 0 }}>
          {(["hub", "band"] as const).map((t) => (
            <Pressable
              key={t}
              accessibilityRole="button"
              onPress={() => setGuideTab(t)}
              style={{
                minHeight: 32,
                paddingHorizontal: 10,
                borderRadius: LUMO_RADIUS.button,
                backgroundColor: guideTab === t ? colors.surface : "transparent",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AppText variant="caption" color={guideTab === t ? colors.accentInk : colors.textSecondary}>
                {t === "hub" ? "LUMO Hub" : "LUMO Band"}
              </AppText>
            </Pressable>
          ))}
        </View>
      </View>
      <Image
        source={guideTab === "hub" ? require("../../../assets/images/setup-qr-pairing.webp") : require("../../../assets/images/band-wrist.webp")}
        accessibilityLabel={guideTab === "hub" ? "Tem QR mặt đáy LUMO Hub" : "Thiết bị đeo LUMO Band"}
        style={{ width: "100%", height: 146, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted }}
        resizeMode="cover"
      />
      <AppText variant="caption" color={colors.textSecondary}>
        {guideTab === "hub"
          ? "Tem QR của LUMO Hub được in ở mặt đáy đế cao su. Lật nhẹ Hub và đưa vào khung ngắm camera."
          : "Tem QR của LUMO Band nằm ở mặt sau hộp sản phẩm. Hoặc bấm nhanh 3 lần nút giữa trên Hub rồi đặt Band sát Hub trong 20cm."}
      </AppText>
    </SurfaceCard>
  );
}