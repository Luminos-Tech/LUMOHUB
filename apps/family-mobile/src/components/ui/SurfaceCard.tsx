import React, { type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { useLumoTheme } from "@/context/ThemeContext";

interface SurfaceCardProps {
  children: ReactNode;
  elevated?: boolean;
  ambient?: boolean;
  ambientTone?: "accent" | "safe" | "warn" | "danger" | "offline";
  tone?: "default" | "safe" | "warn" | "danger" | "offline";
  style?: StyleProp<ViewStyle>;
  className?: string;
}

export function SurfaceCard({
  children,
  elevated = false,
  ambient = false,
  ambientTone = "accent",
  tone = "default",
  style,
  className,
}: SurfaceCardProps) {
  const { colors, isDark } = useLumoTheme();

  const ambientBarColor =
    ambientTone === "safe"
      ? colors.safe
      : ambientTone === "warn"
        ? colors.warn
        : ambientTone === "danger"
          ? colors.danger
          : ambientTone === "offline"
            ? colors.offlineBadgeBg
            : colors.accentBright;

  const toneStyle = elevated
    ? { bg: colors.surfaceElevated, border: "transparent", width: 0, flat: true }
    : tone === "safe"
      ? { bg: colors.safeSoft, border: colors.safe, width: 1, flat: true }
      : tone === "warn"
        ? { bg: colors.warnSoft, border: colors.warn, width: 1, flat: true }
        : tone === "danger"
          ? { bg: colors.dangerSoft, border: colors.danger, width: 1, flat: true }
          : tone === "offline"
            ? { bg: colors.offlineSoft, border: colors.border, width: 1, flat: true }
            : {
                bg: colors.surface,
                border: ambient ? colors.borderStrong : colors.border,
                width: 1,
                flat: false,
              };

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
          overflow: "hidden",
          shadowColor: colors.text,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: toneStyle.flat ? 0 : isDark ? 0.32 : 0.07,
          shadowRadius: 16,
          elevation: toneStyle.flat ? 0 : isDark ? 3 : 2,
        },
        style,
      ]}
    >
      {ambient && !elevated && tone === "default" ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 3.5,
            backgroundColor: ambientBarColor,
            opacity: ambientTone === "offline" ? 0.9 : isDark ? 0.72 : 0.85,
          }}
        />
      ) : null}
      {children}
    </View>
  );
}
