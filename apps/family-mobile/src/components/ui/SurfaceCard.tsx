import React, { type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { useLumoTheme } from "@/context/ThemeContext";

interface SurfaceCardProps {
  children: ReactNode;
  elevated?: boolean;
  tone?: "default" | "safe" | "warn" | "danger" | "offline";
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function SurfaceCard({
  children,
  elevated = false,
  tone = "default",
  style,
  className,
}: SurfaceCardProps) {
  const { colors, isDark } = useLumoTheme();

  const toneStyle = elevated
    ? { bg: colors.bgMuted, border: "transparent", width: 0, flat: true }
    : tone === "safe"
      ? { bg: colors.safeSoft, border: "transparent", width: 0, flat: true }
      : tone === "warn"
        ? { bg: colors.warnSoft, border: "transparent", width: 0, flat: true }
        : tone === "danger"
          ? { bg: colors.dangerSoft, border: "transparent", width: 0, flat: true }
          : tone === "offline"
            ? { bg: colors.offlineSoft, border: "transparent", width: 0, flat: true }
            : { bg: colors.surface, border: colors.border, width: 1, flat: false };

  return (
    <View
      className={className}
      style={[
        {
          backgroundColor: toneStyle.bg,
          borderColor: toneStyle.border,
          borderWidth: toneStyle.width,
          borderRadius: elevated ? LUMO_RADIUS.subcard : LUMO_RADIUS.card,
          padding: elevated ? 12 : 16,
          shadowColor: colors.text,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: toneStyle.flat ? 0 : isDark ? 0.25 : 0.06,
          shadowRadius: 16,
          elevation: toneStyle.flat ? 0 : 2,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
