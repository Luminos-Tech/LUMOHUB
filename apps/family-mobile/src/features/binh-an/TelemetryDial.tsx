import React from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

export type DialTone = "safe" | "accent" | "warn" | "danger" | "offline";

interface TelemetryDialProps {
  title: string;
  valueText: string;
  unit?: string;
  subtitle: string;
  progressPct: number | null;
  tone: DialTone;
  ariaLabel: string;
  onPress?: () => void;
}

const RADIUS = 32;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function TelemetryDial({
  title,
  valueText,
  unit,
  subtitle,
  progressPct,
  tone,
  ariaLabel,
  onPress,
}: TelemetryDialProps) {
  const { colors } = useLumoTheme();

  const clamped =
    progressPct !== null && Number.isFinite(progressPct)
      ? Math.max(0, Math.min(100, Math.round(progressPct)))
      : 0;
  const dashOffset =
    progressPct === null ? CIRCUMFERENCE : CIRCUMFERENCE * (1 - clamped / 100);

  const toneColor =
    tone === "safe"
      ? colors.safeInk
      : tone === "accent"
        ? colors.accentInk
        : tone === "warn"
          ? colors.warnInk
          : tone === "danger"
            ? colors.dangerInk
            : colors.offline;

  const body = (
    <>
      <View style={{ width: 72, height: 72, alignItems: "center", justifyContent: "center" }}>
        <Svg width={72} height={72} viewBox="0 0 78 78" style={{ transform: [{ rotate: "-90deg" }] }}>
          <Circle cx={39} cy={39} r={RADIUS} fill="none" stroke={colors.bgMuted} strokeWidth={6.5} />
          <Circle
            cx={39}
            cy={39}
            r={RADIUS}
            fill="none"
            stroke={toneColor}
            strokeWidth={6.5}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        </Svg>
        <View style={{ position: "absolute", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
          <AppText
            variant="num"
            color={progressPct === null ? colors.textMuted : toneColor}
            style={{ fontSize: 13.5, lineHeight: 16 }}
            numberOfLines={1}
          >
            {valueText}
          </AppText>
          {unit ? (
            <AppText variant="caption" style={{ fontSize: 9.5, lineHeight: 11 }}>
              {unit}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={{ alignItems: "center", gap: 1, width: "100%" }}>
        <AppText variant="label" numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 14, textAlign: "center" }}>
          {title}
        </AppText>
        <AppText variant="caption" numberOfLines={2} style={{ fontSize: 10.5, lineHeight: 13, textAlign: "center" }}>
          {subtitle}
        </AppText>
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ariaLabel}
        onPress={onPress}
        style={({ pressed }) => ({
          flex: 1,
          borderRadius: LUMO_RADIUS.subcard,
          backgroundColor: pressed ? colors.bgMuted : "transparent",
          paddingVertical: 8,
          paddingHorizontal: 4,
          alignItems: "center",
          gap: 6,
        })}
      >
        {body}
      </Pressable>
    );
  }

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={ariaLabel}
      accessibilityValue={{ min: 0, max: 100, now: progressPct === null ? 0 : clamped }}
      style={{
        flex: 1,
        paddingVertical: 8,
        paddingHorizontal: 4,
        alignItems: "center",
        gap: 6,
      }}
    >
      {body}
    </View>
  );
}
