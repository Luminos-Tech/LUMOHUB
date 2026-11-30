/**
 * LUMO Family v3.0 Design Tokens — Bright Sky & Electric Cobalt (Default) + Deep Sapphire Dark.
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
  onAccent: "#FFFFFF",
  accentBright: "#3B82F6",
  accentSky: "#60A5FA",
  accentDeep: "#1E3FA3",
  accentInk: "#2558D9",
  safe: "#059669",
  safeSoft: "#D1FAE5",
  safeInk: "#047857",
  warn: "#D97706",
  warnSoft: "#FEF3C7",
  warnInk: "#B45309",
  danger: "#E11D48",
  dangerSoft: "#FFE4E6",
  dangerInk: "#BE123C",
  offline: "#64748B",
  offlineSoft: "#F1F5F9",
  coral: "#C83E1B",
} as const;

export type LumoColorPalette = { [K in keyof typeof LUMO_COLORS]: string };
export type ThemeMode = "light" | "dark" | "system";

export const LUMO_DARK_COLORS: LumoColorPalette = {
  bg: "#080E1A",
  bgMuted: "#111B2E",
  surface: "#0F172A",
  surfaceElevated: "#17233B",
  border: "#1E3154",
  borderStrong: "#2C4575",
  text: "#F1F6FF",
  textSecondary: "#9CB2D4",
  textMuted: "#6C83A8",
  accent: "#2563EB",
  accentHover: "#3B82F6",
  accentSoft: "#162A52",
  onAccent: "#FFFFFF",
  accentBright: "#3B82F6",
  accentSky: "#60A5FA",
  accentDeep: "#1E3FA3",
  accentInk: "#60A5FA",
  safe: "#059669",
  safeSoft: "#0B2E26",
  safeInk: "#34D399",
  warn: "#D97706",
  warnSoft: "#33250B",
  warnInk: "#FBBF24",
  danger: "#E11D48",
  dangerSoft: "#361120",
  dangerInk: "#FB7185",
  offline: "#64748B",
  offlineSoft: "#1A2438",
  coral: "#F97316",
};

export const LUMO_BRAND_SPECTRUM = ["#1E3FA3", "#2558D9", "#3B82F6", "#60A5FA"] as const;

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
  darkColors: LUMO_DARK_COLORS,
  brandSpectrum: LUMO_BRAND_SPECTRUM,
  typography: LUMO_TYPOGRAPHY,
  spacing: LUMO_SPACING,
  radius: LUMO_RADIUS,
  shadow: LUMO_SHADOW,
  touchTargets: LUMO_TOUCH_TARGETS,
} as const;

export type LumoTheme = typeof LUMO_THEME;
