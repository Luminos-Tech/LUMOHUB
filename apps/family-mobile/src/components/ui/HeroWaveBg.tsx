import React from "react";
import { Image, View } from "react-native";
import { useLumoTheme } from "@/context/ThemeContext";

export function HeroWaveBg() {
  const { colors } = useLumoTheme();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        right: -22,
        bottom: -26,
        width: 172,
        height: 172,
        opacity: 0.16,
        transform: [{ rotate: "-6deg" }],
      }}
    >
      <Image
        source={require("../../../assets/images/logo-luminostech.png")}
        style={{ width: "100%", height: "100%", tintColor: colors.heroText }}
        resizeMode="contain"
      />
    </View>
  );
}
