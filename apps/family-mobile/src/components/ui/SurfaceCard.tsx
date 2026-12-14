import React, { type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { useLumoTheme } from "@/context/ThemeContext";

interface SurfaceCardProps {
  children: ReactNode;
  elevated?: boolean;
  ambient?: boolean;
  heroDark?: boolean;
  ambientTone?: "accent" | "safe" | "warn" | "danger" | "offline";
  tone?: "default" | "safe" | "warn" | "danger" | "offline";
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function SurfaceCard({
  children,
  elevated = false,
  heroDark = false,
  ambientTone = "accent",
  tone = "default",
  style,
  className,
}: SurfaceCardProps) {
  const { colors, isDark } = useLumoTheme();

  const isGroupDefault = !heroDark && tone === "default" && !elevated;
  const isNestedTransparent = !heroDark && tone === "default" && elevated;

  const toneStyle = heroDark
    ? {
        bg:
          ambientTone === "offline"
            ? colors.heroOfflineSurface
            : ambientTone === "danger"
              ? colors.heroDangerSurface
              : colors.heroSurface,
        border: isDark ? colors.borderStrong : "transparent",
        width: isDark ? 1 : 0,
        flat: false,
      }
    : tone === "safe"
      ? { bg: colors.safeSoft, border: "transparent", width: 0, flat: true }
      : tone === "warn"
        ? { bg: colors.warnSoft, border: "transparent", width: 0, flat: true }
        : tone === "danger"
          ? { bg: colors.dangerSoft, border: "transparent", width: 0, flat: true }
          : tone === "offline"
            ? { bg: colors.offlineSoft, border: "transparent", width: 0, flat: true }
            : isGroupDefault
              ? {
                  bg: colors.surface,
                  border: colors.border,
                  width: 1,
                  flat: isDark,
                }
              : {
                  bg: "transparent",
                  border: "transparent",
                  width: 0,
                  flat: true,
                };

  return (
    <View
      className={className}
      style={[
        {
          backgroundColor: toneStyle.bg,
          borderColor: toneStyle.border,
          borderWidth: toneStyle.width,
          borderRadius: heroDark ? LUMO_RADIUS.hero : isNestedTransparent ? 0 : isGroupDefault ? 22 : LUMO_RADIUS.subcard,
          padding: isNestedTransparent ? 0 : heroDark || isGroupDefault ? 16 : 12,
          overflow: isNestedTransparent ? "visible" : "hidden",
          shadowColor: heroDark ? toneStyle.bg : colors.text,
          shadowOffset: { width: 0, height: heroDark ? 10 : isGroupDefault ? 4 : 0 },
          shadowOpacity: toneStyle.flat ? 0 : heroDark ? (isDark ? 0.45 : 0.24) : isGroupDefault ? (isDark ? 0 : 0.05) : 0,
          shadowRadius: heroDark ? 22 : isGroupDefault ? 14 : 0,
          elevation: toneStyle.flat ? 0 : heroDark ? 5 : isGroupDefault && !isDark ? 1 : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
