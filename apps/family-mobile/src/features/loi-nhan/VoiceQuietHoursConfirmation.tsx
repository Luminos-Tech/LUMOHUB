import React from "react";
import { View } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { TouchButton } from "@/components/ui/TouchButton";
import { useLumoTheme } from "@/context/ThemeContext";

export function VoiceQuietHoursConfirmation({ onPlay, onCancel }: { onPlay: () => void; onCancel: () => void }) {
  const { colors } = useLumoTheme();
  return (
    <View style={{ borderRadius: LUMO_RADIUS.subcard, backgroundColor: colors.warnSoft, padding: 12, gap: 10 }}>
      <AppText variant="label">Đang trong Giờ yên tĩnh. Vẫn phát?</AppText>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
        <TouchButton size="sm" variant="secondary" onPress={onCancel}>Để sau</TouchButton>
        <TouchButton size="sm" onPress={onPlay}>Phát</TouchButton>
      </View>
    </View>
  );
}
