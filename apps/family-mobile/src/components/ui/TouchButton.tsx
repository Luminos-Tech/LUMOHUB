import React, { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { LUMO_RADIUS, LUMO_TOUCH_TARGETS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export type TouchButtonVariant = "primary" | "warm" | "secondary" | "danger" | "safe" | "ghost";
export type TouchButtonSize = "sm" | "md" | "lg";

interface TouchButtonProps {
  children: ReactNode;
  onPress: () => void;
  variant?: TouchButtonVariant;
  size?: TouchButtonSize;
  pill?: boolean;
  fullWidth?: boolean;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

function extractPlainText(node: ReactNode): { isTextOnly: boolean; text: string } {
  if (node === null || node === undefined || typeof node === "boolean") {
    return { isTextOnly: true, text: "" };
  }
  if (typeof node === "string" || typeof node === "number") {
    return { isTextOnly: true, text: String(node) };
  }
  if (Array.isArray(node)) {
    let combined = "";
    for (const item of node) {
      const part = extractPlainText(item);
      if (!part.isTextOnly) return { isTextOnly: false, text: "" };
      combined += part.text;
    }
    return { isTextOnly: true, text: combined };
  }
  return { isTextOnly: false, text: "" };
}

export function TouchButton({
  children,
  onPress,
  variant = "primary",
  size = "md",
  pill,
  fullWidth = false,
  loading = false,
  disabled = false,
  icon,
  accessibilityLabel,
  style,
}: TouchButtonProps) {
  const { colors } = useLumoTheme();
  const reducedMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);

  const usePill = pill ?? (variant === "primary" || variant === "warm" || variant === "safe" || variant === "danger");
  const palette =
    variant === "primary"
      ? { bg: colors.accent, fg: colors.onAccent, border: "transparent" }
      : variant === "warm"
        ? { bg: colors.warmPop, fg: colors.warmPopInk, border: "transparent" }
        : variant === "danger"
          ? { bg: colors.danger, fg: colors.onAccent, border: "transparent" }
          : variant === "safe"
            ? { bg: colors.safe, fg: colors.onAccent, border: "transparent" }
            : variant === "ghost"
              ? { bg: "transparent", fg: colors.textSecondary, border: "transparent" }
              : { bg: colors.bgMuted, fg: colors.text, border: "transparent" };

  const minHeight = size === "sm" ? 40 : size === "lg" ? 52 : LUMO_TOUCH_TARGETS.min;
  const hitSlop = size === "sm" ? 4 : undefined;
  const paddingHorizontal = size === "sm" ? 13 : size === "lg" ? 20 : 16;
  const paddingVertical = size === "sm" ? 7 : size === "lg" ? 11 : 9;
  const labelFontSize = size === "sm" ? 13.5 : size === "lg" ? 15 : 14;
  const isDisabled = disabled || loading;

  const plainText = extractPlainText(children);
  const flatStyle = StyleSheet.flatten(style) ?? {};
  const hasCallerBorderColor = Boolean(
    flatStyle.borderColor && flatStyle.borderColor !== "transparent"
  );
  const resolvedBorderWidth =
    typeof flatStyle.borderWidth === "number"
      ? flatStyle.borderWidth
      : hasCallerBorderColor
        ? 1
        : 0;

  const handlePress = () => {
    if (isDisabled) return;
    void Haptics.impactAsync(
      variant === "danger" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light
    ).catch(() => {});
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? (plainText.isTextOnly && plainText.text ? plainText.text : undefined)
      }
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      hitSlop={hitSlop}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={handlePress}
      style={[
        {
          minHeight,
          minWidth: LUMO_TOUCH_TARGETS.min,
          borderRadius: usePill ? LUMO_RADIUS.pill : LUMO_RADIUS.button,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: resolvedBorderWidth,
          paddingHorizontal,
          paddingVertical,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          opacity: isDisabled ? 0.55 : 1,
          width: fullWidth ? "100%" : undefined,
          transform: [{ scale: pressed && !reducedMotion && !isDisabled ? 0.97 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : icon ? (
        <View style={{ flexShrink: 0 }}>{icon}</View>
      ) : null}
      {plainText.isTextOnly ? (
        <AppText
          variant="label"
          color={palette.fg}
          numberOfLines={2}
          ellipsizeMode="tail"
          style={{
            flexShrink: 1,
            fontFamily: "BeVietnamPro_700Bold",
            fontSize: labelFontSize,
            lineHeight: Math.round(labelFontSize * 1.35),
            textAlign: "center",
          }}
        >
          {plainText.text}
        </AppText>
      ) : (
        children
      )}
    </Pressable>
  );
}
