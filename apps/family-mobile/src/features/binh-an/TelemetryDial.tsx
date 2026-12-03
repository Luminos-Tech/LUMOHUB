import React from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { LUMO_RADIUS } from "@lumohub/family-shared";
import { AppText } from "@/components/ui/AppText";
import { useLumoTheme } from "@/context/ThemeContext";

export type DialTone = "safe" | "accent" | "power" | "warn" | "danger" | "offline";

interface TelemetryDialProps {
  title: string;
  valueText: string;
  unit?: string;
  subtitle: string;
  progressPct: number | null;
  tone: DialTone;
  ariaLabel: string;
  onDark?: boolean;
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
  onDark = false,
  onPress,
}: TelemetryDialProps) {
  const { colors } = useLumoTheme();

  const isOffline = tone === "offline";
  const clamped =
    progressPct !== null && Number.isFinite(progressPct)
      ? Math.max(0, Math.min(100, Math.round(progressPct)))
      : 0;
  const dashOffset =
    isOffline ? 0 : progressPct === null ? CIRCUMFERENCE : CIRCUMFERENCE * (1 - clamped / 100);

  const toneColor = onDark
    ? tone === "safe"
      ? colors.heroSafe
      : tone === "accent"
        ? colors.heroAccent
        : tone === "power"
          ? colors.heroPower
          : tone === "warn"
            ? colors.heroWarn
            : tone === "danger"
              ? colors.heroDanger
              : colors.heroTextSecondary
    : tone === "safe"
      ? colors.safeInk
      : tone === "accent"
        ? colors.accentInk
        : tone === "power"
          ? colors.powerInk
          : tone === "warn"
            ? colors.warnInk
            : tone === "danger"
              ? colors.dangerInk
              : colors.offline;

  const trackColor = onDark ? colors.heroTrack : colors.bgMuted;
  const offlineRingColor = onDark ? colors.heroTextSecondary : colors.borderStrong;
  const titleColor = onDark ? colors.heroText : colors.text;
  const unitColor = onDark ? colors.heroTextSecondary : colors.textSecondary;
  const mutedValueColor = onDark ? colors.heroTextSecondary : colors.textMuted;

  const body = (
    <>
      <View style={{ width: 72, height: 72, alignItems: "center", justifyContent: "center" }}>
        <Svg width={72} height={72} viewBox="0 0 78 78">
          <Circle cx={39} cy={39} r={RADIUS} fill="none" stroke={trackColor} strokeWidth={6.5} />
          <Circle
            cx={39}
            cy={39}
            r={RADIUS}
            rotation={-90}
            originX={39}
            originY={39}
            fill="none"
            stroke={isOffline ? offlineRingColor : toneColor}
            strokeOpacity={isOffline ? (onDark ? 0.6 : 0.85) : 1}
            strokeWidth={6.5}
            strokeLinecap={isOffline ? "butt" : "round"}
            strokeDasharray={isOffline ? "5 5" : CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        </Svg>
        <View
          style={{
            position: "absolute",
            maxWidth: 46,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 2,
          }}
        >
          <AppText
            variant="num"
            color={isOffline || progressPct === null ? mutedValueColor : toneColor}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            numberOfLines={1}
            style={{
              fontSize: 13,
              lineHeight: 16,
              textAlign: "center",
              opacity: isOffline || progressPct === null ? (onDark ? 0.8 : 0.72) : 1,
            }}
          >
            {valueText}
          </AppText>
          {unit ? (
            <AppText
              variant="caption"
              numberOfLines={1}
              color={unitColor}
              style={{ fontSize: 9.5, lineHeight: 13, textAlign: "center" }}
            >
              {unit}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={{ alignItems: "center", gap: 3, width: "100%" }}>
        <AppText
          variant="label"
          color={titleColor}
          numberOfLines={2}
          style={{ fontSize: 12, lineHeight: 16, textAlign: "center" }}
        >
          {title}
        </AppText>
        {isOffline ? (
          <View
            style={{
              backgroundColor: colors.offlineBadgeBg,
              borderRadius: LUMO_RADIUS.pill,
              paddingHorizontal: 7,
              paddingVertical: 2,
              maxWidth: "100%",
            }}
          >
            <AppText
              variant="caption"
              color={colors.offlineBadgeFg}
              numberOfLines={1}
              style={{ fontSize: 10, lineHeight: 13, fontFamily: "BeVietnamPro_700Bold", textAlign: "center" }}
            >
              {subtitle}
            </AppText>
          </View>
        ) : (
          <AppText
            variant="caption"
            color={toneColor}
            numberOfLines={2}
            style={{ fontSize: 11, lineHeight: 15, fontFamily: "BeVietnamPro_600SemiBold", textAlign: "center" }}
          >
            {subtitle}
          </AppText>
        )}
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ariaLabel}
        onPress={onPress}
        style={{
          flex: 1,
          minWidth: 0,
          borderRadius: LUMO_RADIUS.subcard,
          paddingVertical: 8,
          paddingHorizontal: 4,
          alignItems: "center",
          gap: 6,
        }}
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
        minWidth: 0,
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
