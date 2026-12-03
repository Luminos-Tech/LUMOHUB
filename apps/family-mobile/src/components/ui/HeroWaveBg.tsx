import React from "react";
import { Image, View } from "react-native";
import { useLumoTheme } from "@/context/ThemeContext";

export function HeroWaveBg() {
  const { colors } = useLumoTheme();

  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: -22,
        right: -22,
        width: 176,
        height: 176,
        opacity: 0.18,
        transform: [{ rotate: "-6deg" }],
      }}
    >
      <Image
        source={require("../../../assets/images/logo-luminostech.png")}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: "100%", height: "100%", tintColor: colors.heroText }}
        resizeMode="contain"
      />
    </View>
  );
}
