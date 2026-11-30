import React from "react";
import { Text, type TextProps, type TextStyle } from "react-native";
import { LUMO_COLORS, LUMO_TYPOGRAPHY } from "@lumohub/family-shared";

export type AppTextVariant =
  | "hero"
  | "h1"
  | "h2"
  | "h3"
  | "body"
  | "secondary"
  | "caption"
  | "label"
  | "num";

interface AppTextProps extends TextProps {
  variant?: AppTextVariant;
  color?: string;
}

const VARIANT_STYLES: Record<AppTextVariant, TextStyle> = {
  hero: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 24,
    lineHeight: Math.round(24 * LUMO_TYPOGRAPHY.headingLineHeight),
    letterSpacing: -0.2,
    color: LUMO_COLORS.text,
  },
  h1: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 20,
    lineHeight: Math.round(20 * LUMO_TYPOGRAPHY.headingLineHeight),
    letterSpacing: -0.1,
    color: LUMO_COLORS.text,
  },
  h2: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 17,
    lineHeight: Math.round(17 * LUMO_TYPOGRAPHY.headingLineHeight),
    color: LUMO_COLORS.text,
  },
  h3: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 15,
    lineHeight: 21,
    color: LUMO_COLORS.text,
  },
  body: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 16,
    lineHeight: Math.round(16 * LUMO_TYPOGRAPHY.bodyLineHeight),
    color: LUMO_COLORS.text,
  },
  secondary: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 14,
    lineHeight: 22,
    color: LUMO_COLORS.textSecondary,
  },
  caption: {
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
    lineHeight: 18,
    color: LUMO_COLORS.textMuted,
  },
  label: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 14,
    lineHeight: 20,
    color: LUMO_COLORS.text,
  },
  num: {
    fontFamily: "Manrope_700Bold",
    fontSize: 16,
    lineHeight: 22,
    fontVariant: ["tabular-nums"],
    color: LUMO_COLORS.text,
  },
};

export function AppText({ variant = "body", color, style, ...rest }: AppTextProps) {
  return (
    <Text
      {...rest}
      style={[VARIANT_STYLES[variant], color ? { color } : undefined, style]}
    />
  );
}
