import React, { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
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
  const [open, setOpen] = useState(false);

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={{
          minHeight: 36,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
          Xem vị trí tem QR &amp; mẹo ghép
        </AppText>
        {open ? <ChevronUp size={18} color={colors.textMuted} /> : <ChevronDown size={18} color={colors.textMuted} />}
      </Pressable>

      {open ? (
        <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
          <View style={{ flexDirection: "row", backgroundColor: colors.bgMuted, borderRadius: LUMO_RADIUS.button, padding: 3, gap: 2, alignSelf: "flex-start" }}>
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
          <Image
            source={guideTab === "hub" ? require("../../../assets/images/setup-qr-pairing.webp") : require("../../../assets/images/band-wrist.webp")}
            accessibilityLabel={guideTab === "hub" ? "Tem QR mặt đáy LUMO Hub" : "Thiết bị đeo LUMO Band"}
            style={{ width: "100%", height: 140, borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.bgMuted }}
            resizeMode="cover"
          />
          <AppText variant="caption" color={colors.textSecondary}>
            {guideTab === "hub"
              ? "Tem QR dán ở mặt đáy đế cao su LUMO Hub."
              : "Tem ở mặt sau hộp, hoặc nhấn 3 lần nút Hub rồi đặt Band cách < 20cm."}
          </AppText>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
