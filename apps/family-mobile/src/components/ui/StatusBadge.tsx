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
      ? { bg: colors.safeSoft, fg: colors.safeInk, dot: colors.safeInk }
      : tone === "warn"
        ? { bg: colors.warnSoft, fg: colors.warnInk, dot: colors.warnInk }
        : tone === "danger"
          ? { bg: colors.dangerSoft, fg: colors.dangerInk, dot: colors.dangerInk }
          : tone === "accent"
            ? { bg: colors.accentSoft, fg: colors.accentInk, dot: colors.accentInk }
            : { bg: colors.offlineBadgeBg, fg: colors.offlineBadgeFg, dot: colors.offlineBadgeDot };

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
        flexShrink: 0,
        maxWidth: "100%",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        backgroundColor: palette.bg,
        borderRadius: LUMO_RADIUS.pill,
        paddingHorizontal: 10,
        paddingVertical: 5,
      }}
    >
      <View style={{ width: 12, height: 12, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        {tone === "safe" ? (
          <View
            style={{
              position: "absolute",
              width: 12,
              height: 12,
              borderRadius: LUMO_RADIUS.pill,
              backgroundColor: colors.safe,
              opacity: 0.24,
            }}
          />
        ) : null}
        <Animated.View
          style={{
            width: 7,
            height: 7,
            borderRadius: LUMO_RADIUS.pill,
            backgroundColor: palette.dot,
            opacity: pulse && !reducedMotion ? pulseAnim : 1,
          }}
        />
      </View>
      <AppText
        variant="caption"
        color={palette.fg}
        numberOfLines={1}
        ellipsizeMode="tail"
        style={{
          flexShrink: 1,
          fontFamily: "BeVietnamPro_600SemiBold",
          fontSize: 12,
          lineHeight: 16,
        }}
      >
        {label}
      </AppText>
    </View>
  );
}
