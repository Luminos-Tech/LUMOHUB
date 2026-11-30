/**
 * LUMO Family v2.1 Design Tokens — Bright Sky & Electric Cobalt.
 * Single source of truth shared between apps/family-web and apps/family-mobile.
 */

export const LUMO_COLORS = {
  bg: "#F7FAFF",
  bgMuted: "#EAF3FF",
  surface: "#FFFFFF",
  surfaceElevated: "#F2F8FF",
  border: "#CFE4FF",
  borderStrong: "#9EC5F8",
  text: "#172554",
  textSecondary: "#3B5284",
  textMuted: "#5B73A3",
  accent: "#2558D9",
  accentHover: "#1D47B8",
  accentSoft: "#D6EBFF",
  safe: "#059669",
  safeSoft: "#D1FAE5",
  warn: "#D97706",
  warnSoft: "#FEF3C7",
  danger: "#E11D48",
  dangerSoft: "#FFE4E6",
  offline: "#64748B",
  offlineSoft: "#F1F5F9",
} as const;

export const LUMO_TYPOGRAPHY = {
  primaryFamily: "Be Vietnam Pro",
  numericFamily: "Manrope",
  weights: [400, 500, 600, 700] as const,
  extraboldLock: 700 as const,
  baseFontSizePx: 16,
  headingLineHeight: 1.24,
  bodyLineHeight: 1.6,
  headingLetterSpacing: "-0.005em",
} as const;

export const LUMO_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
} as const;

export const LUMO_RADIUS = {
  card: 20,
  subcard: 14,
  button: 12,
  pill: 9999,
} as const;

export const LUMO_SHADOW = {
  card: "0 8px 24px -4px rgba(23, 37, 84, 0.06)",
} as const;

export const LUMO_TOUCH_TARGETS = {
  min: 44,
  cta: 56,
} as const;

export const LUMO_THEME = {
  colors: LUMO_COLORS,
  typography: LUMO_TYPOGRAPHY,
  spacing: LUMO_SPACING,
  radius: LUMO_RADIUS,
  shadow: LUMO_SHADOW,
  touchTargets: LUMO_TOUCH_TARGETS,
} as const;

export type LumoTheme = typeof LUMO_THEME;
