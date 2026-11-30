import React, { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { LUMO_COLORS, LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export type BadgeTone = "safe" | "warn" | "danger" | "offline" | "accent";

interface StatusBadgeProps {
  tone: BadgeTone;
  label: string;
  pulse?: boolean;
}

const TONE_STYLES: Record<BadgeTone, { bg: string; fg: string; border: string }> = {
  safe: { bg: LUMO_COLORS.safeSoft, fg: LUMO_COLORS.safe, border: LUMO_COLORS.safe },
  warn: { bg: LUMO_COLORS.warnSoft, fg: LUMO_COLORS.warn, border: LUMO_COLORS.warn },
  danger: { bg: LUMO_COLORS.dangerSoft, fg: LUMO_COLORS.danger, border: LUMO_COLORS.danger },
  offline: { bg: LUMO_COLORS.offlineSoft, fg: LUMO_COLORS.offline, border: LUMO_COLORS.border },
  accent: { bg: LUMO_COLORS.accentSoft, fg: LUMO_COLORS.accent, border: LUMO_COLORS.borderStrong },
};

export function StatusBadge({ tone, label, pulse = false }: StatusBadgeProps) {
  const reducedMotion = useReducedMotion();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const palette = TONE_STYLES[tone];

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
