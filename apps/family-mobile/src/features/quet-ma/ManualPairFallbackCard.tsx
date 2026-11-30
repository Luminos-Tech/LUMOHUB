import React, { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { AppTextInput } from "@/components/ui/AppTextInput";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { TouchButton } from "@/components/ui/TouchButton";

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
  const [manualTab, setManualTab] = useState<"hub" | "band">("hub");
  const [manualInput, setManualInput] = useState("");

  const handlePress = async () => {
    const val = manualInput;
    await onSubmit(manualTab, val);
    setManualInput("");
  };

  return (
    <SurfaceCard style={{ gap: 10 }}>
      <Image
        source={require("../../../assets/images/setup-qr-pairing.webp")}
        accessibilityLabel="Tem QR ở mặt đáy LUMO Hub v2"
        style={{
          width: "100%",
          height: 140,
          borderRadius: LUMO_RADIUS.subcard,
          borderWidth: 1,
          borderColor: LUMO_COLORS.border,
        }}
        resizeMode="cover"
      />
      <AppText variant="label">Hoặc dán mã QR / nhập thủ công</AppText>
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
              borderColor: manualTab === tab ? LUMO_COLORS.accent : LUMO_COLORS.border,
              backgroundColor: manualTab === tab ? LUMO_COLORS.accentSoft : LUMO_COLORS.surface,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <AppText variant="caption" color={manualTab === tab ? LUMO_COLORS.accent : LUMO_COLORS.textSecondary}>
              {tab === "hub" ? "LUMO Hub" : "LUMO Band"}
            </AppText>
          </Pressable>
        ))}
      </View>
      <AppTextInput
        value={manualInput}
        onChangeText={setManualInput}
        autoCapitalize="characters"
        placeholder={manualTab === "hub" ? "LUMO2:LH2-8F3K9A2B:7X9P2M4Q" : "LUMOBAND:AA:BB:CC:DD:EE:01"}
      />
      <TouchButton fullWidth loading={busy} onPress={() => void handlePress()}>
        {manualTab === "hub" ? "Ghép nối LUMO Hub" : `Ghép LUMO Band vào khe ${slotIndex}`}
      </TouchButton>
    </SurfaceCard>
  );
}
