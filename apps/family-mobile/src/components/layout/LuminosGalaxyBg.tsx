import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { useLumoTheme } from "@/context/ThemeContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface StarSpec {
  x: number;
  y: number;
  r: number;
  op: number;
  group: 0 | 1;
}

const DARK_STARS: StarSpec[] = [
  { x: 0.10, y: 0.14, r: 2.8, op: 0.92, group: 0 }, { x: 0.24, y: 0.08, r: 2.1, op: 0.72, group: 1 },
  { x: 0.39, y: 0.18, r: 3.1, op: 0.95, group: 0 }, { x: 0.56, y: 0.11, r: 2.3, op: 0.76, group: 1 },
  { x: 0.73, y: 0.20, r: 3.3, op: 0.96, group: 0 }, { x: 0.89, y: 0.12, r: 2.6, op: 0.85, group: 1 },
  { x: 0.15, y: 0.36, r: 2.4, op: 0.78, group: 1 }, { x: 0.31, y: 0.44, r: 3.0, op: 0.90, group: 0 },
  { x: 0.48, y: 0.35, r: 2.2, op: 0.80, group: 1 }, { x: 0.64, y: 0.48, r: 2.9, op: 0.88, group: 0 },
  { x: 0.81, y: 0.39, r: 2.4, op: 0.82, group: 1 }, { x: 0.92, y: 0.54, r: 2.7, op: 0.84, group: 0 },
  { x: 0.08, y: 0.68, r: 3.0, op: 0.90, group: 0 }, { x: 0.22, y: 0.76, r: 2.4, op: 0.80, group: 1 },
  { x: 0.38, y: 0.64, r: 2.6, op: 0.86, group: 0 }, { x: 0.53, y: 0.72, r: 3.2, op: 0.94, group: 1 },
  { x: 0.69, y: 0.82, r: 2.3, op: 0.74, group: 0 }, { x: 0.85, y: 0.71, r: 2.8, op: 0.88, group: 1 },
  { x: 0.14, y: 0.89, r: 2.5, op: 0.80, group: 1 }, { x: 0.44, y: 0.91, r: 2.9, op: 0.88, group: 0 },
  { x: 0.77, y: 0.93, r: 2.4, op: 0.76, group: 1 },
];

const LIGHT_SPARKLES: StarSpec[] = [
  { x: 0.12, y: 0.14, r: 3.0, op: 0.88, group: 0 }, { x: 0.32, y: 0.10, r: 2.5, op: 0.78, group: 1 },
  { x: 0.52, y: 0.18, r: 3.3, op: 0.92, group: 0 }, { x: 0.74, y: 0.12, r: 2.6, op: 0.82, group: 1 },
  { x: 0.88, y: 0.22, r: 3.1, op: 0.88, group: 0 }, { x: 0.20, y: 0.36, r: 2.8, op: 0.82, group: 1 },
  { x: 0.44, y: 0.46, r: 3.2, op: 0.90, group: 0 }, { x: 0.68, y: 0.38, r: 2.7, op: 0.84, group: 1 },
  { x: 0.86, y: 0.50, r: 2.9, op: 0.86, group: 0 }, { x: 0.14, y: 0.66, r: 2.8, op: 0.84, group: 0 },
  { x: 0.36, y: 0.74, r: 2.6, op: 0.80, group: 1 }, { x: 0.58, y: 0.68, r: 3.1, op: 0.90, group: 0 },
  { x: 0.80, y: 0.78, r: 2.7, op: 0.84, group: 1 }, { x: 0.24, y: 0.88, r: 2.9, op: 0.86, group: 1 },
  { x: 0.66, y: 0.90, r: 3.0, op: 0.88, group: 0 },
];

const STAR_DUST: readonly [number, number, number][] = [
  [0.18, 0.82, 1.2], [0.27, 0.71, 1.4], [0.34, 0.60, 1.0], [0.41, 0.52, 1.5],
  [0.49, 0.46, 1.2], [0.57, 0.38, 1.4], [0.66, 0.31, 1.1], [0.74, 0.22, 1.3],
  [0.82, 0.15, 1.2], [0.29, 0.79, 1.0], [0.45, 0.57, 1.1], [0.61, 0.41, 1.3],
  [0.71, 0.28, 1.0], [0.87, 0.24, 1.1], [0.16, 0.49, 1.1], [0.89, 0.67, 1.2],
];

function starPath(cx: number, cy: number, r: number): string {
  const d = r * 0.24;
  return `M${cx} ${cy - r} Q${cx + d} ${cy - d} ${cx + r} ${cy} Q${cx + d} ${cy + d} ${cx} ${cy + r} Q${cx - d} ${cy + d} ${cx - r} ${cy} Q${cx - d} ${cy - d} ${cx} ${cy - r} Z`;
}

export function LuminosGalaxyBg() {
  const { width, height } = useWindowDimensions();
  const { colors, isDark } = useLumoTheme();
  const reducedMotion = useReducedMotion();

  const twinkleA = useRef(new Animated.Value(0.85)).current;
  const twinkleB = useRef(new Animated.Value(0.55)).current;
  const cometA = useRef(new Animated.Value(0)).current;
  const cometB = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) {
      twinkleA.setValue(0.85);
      twinkleB.setValue(0.85);
      return;
    }
    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkleA, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(twinkleA, { toValue: 0.52, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkleB, { toValue: 0.48, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(twinkleB, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    const loopCometA = Animated.loop(
      Animated.sequence([
        Animated.delay(900),
        Animated.timing(cometA, { toValue: 1, duration: 1350, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(cometA, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(4600),
      ])
    );
    const loopCometB = Animated.loop(
      Animated.sequence([
        Animated.delay(3400),
        Animated.timing(cometB, { toValue: 1, duration: 1250, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(cometB, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(5400),
      ])
    );
    loopA.start(); loopB.start(); loopCometA.start();
    if (isDark) loopCometB.start();
    return () => { loopA.stop(); loopB.stop(); loopCometA.stop(); loopCometB.stop(); };
  }, [cometA, cometB, isDark, reducedMotion, twinkleA, twinkleB]);

  const stars = isDark ? DARK_STARS : LIGHT_SPARKLES;

  const renderStarGroup = (groupIdx: 0 | 1) => (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      {stars
        .filter((s) => s.group === groupIdx)
        .map((s, idx) => (
          <React.Fragment key={idx}>
            <Path
              d={starPath(s.x * width, s.y * height, s.r * (isDark ? 1.55 : 1.55))}
              fill={isDark ? colors.accentSky : idx % 2 === 0 ? colors.accentSky : colors.plumSoft}
              opacity={s.op * 0.45}
            />
            <Path
              d={starPath(s.x * width, s.y * height, s.r * 1.15)}
              fill={isDark ? (idx % 3 === 0 ? colors.heroText : colors.accentSky) : colors.surface}
              opacity={s.op}
            />
          </React.Fragment>
        ))}
    </Svg>
  );

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="neb1" cx="16%" cy="18%" r="54%">
            <Stop offset="0%" stopColor={colors.plum} stopOpacity={isDark ? 0.24 : 0.42} />
            <Stop offset="100%" stopColor={colors.bg} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="neb2" cx="84%" cy="20%" r="54%">
            <Stop offset="0%" stopColor={isDark ? colors.accent : colors.power} stopOpacity={isDark ? 0.28 : 0.36} />
            <Stop offset="100%" stopColor={colors.bg} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="neb3" cx="50%" cy="46%" r="48%">
            <Stop offset="0%" stopColor={isDark ? colors.accentSky : colors.surface} stopOpacity={isDark ? 0.16 : 0.85} />
            <Stop offset="100%" stopColor={colors.bg} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="neb4" cx="80%" cy="80%" r="50%">
            <Stop offset="0%" stopColor={isDark ? colors.accentBright : colors.accentSky} stopOpacity={isDark ? 0.18 : 0.45} />
            <Stop offset="100%" stopColor={colors.bg} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="neb5" cx="18%" cy="84%" r="48%">
            <Stop offset="0%" stopColor={colors.plum} stopOpacity={isDark ? 0.18 : 0.34} />
            <Stop offset="100%" stopColor={colors.bg} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#neb1)" />
        <Rect x={0} y={0} width={width} height={height} fill="url(#neb2)" />
        <Rect x={0} y={0} width={width} height={height} fill="url(#neb4)" />
        <Rect x={0} y={0} width={width} height={height} fill="url(#neb5)" />
        <Rect x={0} y={0} width={width} height={height} fill="url(#neb3)" />
        {STAR_DUST.map(([mx, my, mr], idx) => (
          <Circle
            key={idx}
            cx={mx * width}
            cy={my * height}
            r={mr}
            fill={isDark ? (idx % 2 === 0 ? colors.heroText : colors.accentSky) : colors.surface}
            opacity={isDark ? 0.5 : 0.72}
          />
        ))}
      </Svg>

      <Animated.View style={[StyleSheet.absoluteFill, { opacity: twinkleA }]}>{renderStarGroup(0)}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: twinkleB }]}>{renderStarGroup(1)}</Animated.View>

      {!reducedMotion ? (
        <Animated.View
          style={{
            position: "absolute",
            top: height * 0.12,
            left: -40,
            transform: [
              { translateX: cometA.interpolate({ inputRange: [0, 1], outputRange: [0, width * 0.85] }) },
              { translateY: cometA.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.24] }) },
              { rotate: "16deg" },
            ],
            opacity: cometA.interpolate({ inputRange: [0, 0.15, 0.82, 1], outputRange: [0, 1, 0.9, 0] }),
          }}
        >
          <Svg width={112} height={14}>
            <Defs>
              <LinearGradient id="cometGradA" x1="0%" y1="50%" x2="100%" y2="50%">
                <Stop offset="0%" stopColor={isDark ? colors.accentSky : colors.plumSoft} stopOpacity={0} />
                <Stop offset="100%" stopColor={colors.surface} stopOpacity={0.95} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={6} width={104} height={2} rx={1} fill="url(#cometGradA)" />
            <Path d={starPath(104, 7, 4.5)} fill={colors.surface} />
          </Svg>
        </Animated.View>
      ) : null}

      {!reducedMotion && isDark ? (
        <Animated.View
          style={{
            position: "absolute",
            top: height * 0.38,
            right: -40,
            transform: [
              { translateX: cometB.interpolate({ inputRange: [0, 1], outputRange: [0, -width * 0.82] }) },
              { translateY: cometB.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.22] }) },
              { rotate: "162deg" },
            ],
            opacity: cometB.interpolate({ inputRange: [0, 0.15, 0.82, 1], outputRange: [0, 0.95, 0.85, 0] }),
          }}
        >
          <Svg width={96} height={14}>
            <Defs>
              <LinearGradient id="cometGradB" x1="0%" y1="50%" x2="100%" y2="50%">
                <Stop offset="0%" stopColor={colors.plum} stopOpacity={0} />
                <Stop offset="100%" stopColor={colors.heroText} stopOpacity={0.95} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={6} width={88} height={2} rx={1} fill="url(#cometGradB)" />
            <Path d={starPath(88, 7, 4)} fill={colors.accentSky} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}
