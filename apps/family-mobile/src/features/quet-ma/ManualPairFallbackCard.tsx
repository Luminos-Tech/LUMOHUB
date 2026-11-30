import React, { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

interface ManualPairFallbackCardProps {
  slotIndex: 1 | 2;
  busy: boolean;
  onSubmit: (tab: "hub" | "band", rawInput: string) => Promise<void>;
}

export function ManualPairFallbackCard({
  slotIndex,
  busy,
  onSubmit,
}: ManualPairFallbackCardProps) {
  const { colors } = useLumoTheme();
  const [expanded, setExpanded] = useState(false);
  const [manualTab, setManualTab] = useState<"hub" | "band">("hub");
  const [manualInput, setManualInput] = useState("");

  const handlePress = async () => {
    const val = manualInput;
    await onSubmit(manualTab, val);
    setManualInput("");
  };

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => setExpanded((v) => !v)}
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 40 }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label">Không quét được? Nhập mã thủ công</AppText>
          <AppText variant="caption">Nhập mã dán dưới đáy loa hoặc mặt sau hộp vòng đeo</AppText>
        </View>
        <ChevronDown size={18} color={colors.textSecondary} style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }} />
      </Pressable>

      {expanded ? (
        <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
          <Image
            source={require("../../../assets/images/setup-qr-pairing.webp")}
            accessibilityLabel="Vị trí tem QR ở mặt đáy loa LUMO Hub"
            style={{ width: "100%", height: 132, borderRadius: LUMO_RADIUS.subcard, borderWidth: 1, borderColor: colors.border }}
            resizeMode="cover"
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["hub", "band"] as const).map((tab) => (
              <Pressable
                key={tab}
                accessibilityRole="button"
                onPress={() => setManualTab(tab)}
                style={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: LUMO_RADIUS.button,
                  borderWidth: 1,
                  borderColor: manualTab === tab ? colors.accent : colors.border,
                  backgroundColor: manualTab === tab ? colors.accentSoft : colors.surface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AppText variant="caption" color={manualTab === tab ? colors.accentInk : colors.textSecondary}>
                  {tab === "hub" ? "Loa LUMO Hub" : "Vòng đeo Band"}
                </AppText>
              </Pressable>
            ))}
          </View>
          <AppTextInput
            value={manualInput}
            onChangeText={setManualInput}
            autoCapitalize="characters"
            placeholder={manualTab === "hub" ? "Nhập mã đáy loa (Serial + PIN)" : "Nhập mã trên hộp vòng đeo"}
          />
          <TouchButton fullWidth loading={busy} onPress={() => void handlePress()}>
            {manualTab === "hub" ? "Ghép nối Loa LUMO Hub" : `Ghép vòng đeo (vị trí ${slotIndex})`}
          </TouchButton>
        </View>
      ) : null}
    </SurfaceCard>
  );
}
