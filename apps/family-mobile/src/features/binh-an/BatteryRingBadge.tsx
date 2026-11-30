import React from "react";
import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Zap } from "lucide-react-native";
import { LUMO_COLORS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";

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
  const clamped = pct !== null ? Math.max(0, Math.min(100, pct)) : null;
  const dashOffset = clamped !== null ? CIRCUMFERENCE * (1 - clamped / 100) : CIRCUMFERENCE;

  const strokeColor =
    clamped === null
      ? LUMO_COLORS.offline
      : clamped < 20
        ? LUMO_COLORS.danger
        : !charging && clamped < 35
          ? LUMO_COLORS.warn
          : LUMO_COLORS.safe;

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: clamped ?? 0 }}
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        style={{ transform: [{ rotate: "-90deg" }] }}
      >
        <Circle
          cx={22}
          cy={22}
          r={RADIUS}
          fill="none"
          stroke={LUMO_COLORS.bgMuted}
          strokeWidth={4}
        />
        <Circle
          cx={22}
          cy={22}
          r={RADIUS}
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
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <AppText
          variant="caption"
          color={LUMO_COLORS.text}
          style={{ fontFamily: "Manrope_700Bold", fontSize: 11, lineHeight: 13 }}
        >
          {clamped !== null ? `${clamped}%` : "--"}
        </AppText>
        {charging ? <Zap size={10} color={LUMO_COLORS.safe} /> : null}
      </View>
    </View>
  );
}
