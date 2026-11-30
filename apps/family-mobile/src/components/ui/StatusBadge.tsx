import React, { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export type BadgeTone = "safe" | "warn" | "danger" | "offline" | "accent";

interface StatusBadgeProps {
  tone: BadgeTone;
  label: string;
  pulse?: boolean;
}

export function StatusBadge({ tone, label, pulse = false }: StatusBadgeProps) {
  const { colors } = useLumoTheme();
  const reducedMotion = useReducedMotion();
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const palette =
    tone === "safe"
      ? { bg: colors.safeSoft, fg: colors.safeInk, border: colors.safe }
      : tone === "warn"
        ? { bg: colors.warnSoft, fg: colors.warnInk, border: colors.warn }
        : tone === "danger"
          ? { bg: colors.dangerSoft, fg: colors.dangerInk, border: colors.danger }
          : tone === "accent"
            ? { bg: colors.accentSoft, fg: colors.accentInk, border: colors.borderStrong }
            : { bg: colors.offlineSoft, fg: colors.textSecondary, border: colors.border };

  useEffect(() => {
    if (!pulse || reducedMotion) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reducedMotion, pulseAnim]);

  return (
    <View
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: palette.bg,
        borderColor: palette.border,
        borderWidth: 1,
        borderRadius: LUMO_RADIUS.pill,
        paddingHorizontal: 9,
        paddingVertical: 4,
      }}
    >
      <Animated.View
        style={{
          width: 6,
          height: 6,
          borderRadius: LUMO_RADIUS.pill,
          backgroundColor: palette.fg,
          opacity: pulse && !reducedMotion ? pulseAnim : 1,
        }}
      />
      <AppText
        variant="caption"
        color={palette.fg}
        style={{ fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11.5, lineHeight: 14 }}
      >
        {label}
      </AppText>
    </View>
  );
}
