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
    ? { bg: colors.surfaceElevated, border: colors.border }
    : tone === "safe"
      ? { bg: colors.safeSoft, border: colors.safe }
      : tone === "warn"
        ? { bg: colors.warnSoft, border: colors.warn }
        : tone === "danger"
          ? { bg: colors.dangerSoft, border: colors.danger }
          : tone === "offline"
            ? { bg: colors.offlineSoft, border: colors.border }
            : { bg: colors.surface, border: colors.border };

  return (
    <View
      className={className}
      style={[
        {
          backgroundColor: toneStyle.bg,
          borderColor: toneStyle.border,
          borderWidth: 1,
          borderRadius: elevated ? LUMO_RADIUS.subcard : LUMO_RADIUS.card,
          padding: elevated ? 12 : 16,
          shadowColor: colors.text,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: isDark ? 0.25 : elevated ? 0.03 : 0.06,
          shadowRadius: 16,
          elevation: elevated ? 1 : 2,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
