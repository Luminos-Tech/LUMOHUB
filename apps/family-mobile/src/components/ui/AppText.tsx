import React from "react";
import { Platform, Text, type TextProps, type TextStyle } from "react-native";
import { useLumoTheme } from "@/context/ThemeContext";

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

const ANDROID_TEXT_BASE: TextStyle =
  Platform.OS === "android" ? { includeFontPadding: false } : {};

const VARIANT_STYLES: Record<AppTextVariant, TextStyle> = {
  hero: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 21,
    lineHeight: 28,
    letterSpacing: -0.2,
  },
  h1: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 19,
    lineHeight: 26,
    letterSpacing: -0.1,
  },
  h2: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 16,
    lineHeight: 23,
  },
  h3: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 15,
    lineHeight: 21,
  },
  body: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 14.5,
    lineHeight: 22,
  },
  secondary: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 13.5,
    lineHeight: 20,
  },
  caption: {
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
    lineHeight: 17,
  },
  label: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 14,
    lineHeight: 20,
  },
  num: {
    fontFamily: "Manrope_700Bold",
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
  },
};

export function AppText({ variant = "body", color, style, ...rest }: AppTextProps) {
  const { colors } = useLumoTheme();
  const defaultColor =
    variant === "secondary"
      ? colors.textSecondary
      : variant === "caption"
        ? colors.textMuted
        : colors.text;

  return (
    <Text
      {...rest}
      style={[ANDROID_TEXT_BASE, VARIANT_STYLES[variant], { color: color ?? defaultColor }, style]}
    />
  );
}
