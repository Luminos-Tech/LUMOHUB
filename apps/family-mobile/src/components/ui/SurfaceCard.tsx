import React, { type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";

interface SurfaceCardProps {
  children: ReactNode;
  elevated?: boolean;
  tone?: "default" | "safe" | "warn" | "danger" | "offline";
  style?: StyleProp<ViewStyle>;
  className?: string;
}

const TONE_MAP = {
  default: { bg: LUMO_COLORS.surface, border: LUMO_COLORS.border },
  safe: { bg: LUMO_COLORS.safeSoft, border: LUMO_COLORS.safe },
  warn: { bg: LUMO_COLORS.warnSoft, border: LUMO_COLORS.warn },
  danger: { bg: LUMO_COLORS.dangerSoft, border: LUMO_COLORS.danger },
  offline: { bg: LUMO_COLORS.offlineSoft, border: LUMO_COLORS.border },
} as const;

export function SurfaceCard({
  children,
  elevated = false,
  tone = "default",
  style,
  className,
}: SurfaceCardProps) {
  const colors = elevated
    ? { bg: LUMO_COLORS.surfaceElevated, border: LUMO_COLORS.border }
    : TONE_MAP[tone];

  return (
    <View
      className={className}
      style={[
        {
          backgroundColor: colors.bg,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: elevated ? LUMO_RADIUS.subcard : LUMO_RADIUS.card,
          padding: elevated ? 12 : 16,
          shadowColor: LUMO_COLORS.text,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: elevated ? 0.03 : 0.06,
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
