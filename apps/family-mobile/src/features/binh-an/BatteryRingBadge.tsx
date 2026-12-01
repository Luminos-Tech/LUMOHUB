import React from "react";
import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Zap } from "lucide-react-native";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

interface BatteryRingBadgeProps {
  pct: number | null;
  charging?: boolean;
  size?: number;
}

const RADIUS = 18;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function BatteryRingBadge({
  pct,
  charging = false,
  size = 50,
}: BatteryRingBadgeProps) {
  const { colors } = useLumoTheme();
  const clamped = pct !== null ? Math.max(0, Math.min(100, pct)) : null;
  const dashOffset = clamped !== null ? CIRCUMFERENCE * (1 - clamped / 100) : CIRCUMFERENCE;

  const strokeColor =
    clamped === null
      ? colors.offline
      : clamped < 20
        ? colors.dangerInk
        : !charging && clamped < 35
          ? colors.warnInk
          : colors.safeInk;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: clamped ?? 0 }}
      style={{ width: size, height: size, flexShrink: 0, alignItems: "center", justifyContent: "center" }}
    >
      <Svg width={size} height={size} viewBox="0 0 44 44">
        <Circle cx={22} cy={22} r={RADIUS} fill="none" stroke={colors.bgMuted} strokeWidth={4} />
        <Circle
          cx={22}
          cy={22}
          r={RADIUS}
          rotation={-90}
          originX={22}
          originY={22}
          fill="none"
          stroke={strokeColor}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          maxWidth: size - 14,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <AppText
          variant="caption"
          color={colors.text}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          numberOfLines={1}
          style={{ fontFamily: "Manrope_700Bold", fontSize: 10.5, lineHeight: 14, textAlign: "center" }}
        >
          {clamped !== null ? `${clamped}%` : "--"}
        </AppText>
        {charging ? <Zap size={9} color={colors.safeInk} /> : null}
      </View>
    </View>
  );
}
