import React, { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";
import { LUMO_COLORS, LUMO_RADIUS, LUMO_TOUCH_TARGETS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export type TouchButtonVariant = "primary" | "secondary" | "danger" | "safe" | "ghost";
export type TouchButtonSize = "sm" | "md" | "lg";

interface TouchButtonProps {
  children: ReactNode;
  onPress: () => void;
  variant?: TouchButtonVariant;
  size?: TouchButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const VARIANT_MAP: Record<TouchButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: LUMO_COLORS.accent, fg: LUMO_COLORS.surface, border: LUMO_COLORS.accent },
  secondary: { bg: LUMO_COLORS.surface, fg: LUMO_COLORS.text, border: LUMO_COLORS.border },
  danger: { bg: LUMO_COLORS.danger, fg: LUMO_COLORS.surface, border: LUMO_COLORS.danger },
  safe: { bg: LUMO_COLORS.safe, fg: LUMO_COLORS.surface, border: LUMO_COLORS.safe },
  ghost: { bg: "transparent", fg: LUMO_COLORS.textSecondary, border: "transparent" },
};

export function TouchButton({
  children,
  onPress,
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled = false,
  icon,
  accessibilityLabel,
  style,
}: TouchButtonProps) {
  const reducedMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const palette = VARIANT_MAP[variant];
  const minHeight =
    size === "sm" ? 38 : size === "lg" ? 48 : LUMO_TOUCH_TARGETS.min;
  const paddingHorizontal = size === "sm" ? 12 : size === "lg" ? 18 : 14;
  const paddingVertical = size === "sm" ? 7 : size === "lg" ? 10 : 9;
  const labelFontSize = size === "sm" ? 13 : size === "lg" ? 15 : 14;
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled) return;
    void Haptics.impactAsync(
      variant === "danger"
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light
    ).catch(() => {});
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? (typeof children === "string" ? children : undefined)
      }
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={handlePress}
      style={[
        {
          minHeight,
          minWidth: LUMO_TOUCH_TARGETS.min,
          borderRadius: LUMO_RADIUS.button,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: variant === "ghost" ? 0 : 1,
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
        <View>{icon}</View>
      ) : null}
      {typeof children === "string" ? (
        <AppText
          variant="label"
          color={palette.fg}
          style={{
            fontFamily: "BeVietnamPro_700Bold",
            fontSize: labelFontSize,
            textAlign: "center",
          }}
        >
          {children}
        </AppText>
      ) : (
        children
      )}
    </Pressable>
  );
}
