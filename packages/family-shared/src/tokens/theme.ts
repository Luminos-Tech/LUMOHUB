/**
 * LUMO Family v3.0 Design Tokens — Bright Sky & Electric Cobalt (Default) + Deep Sapphire Dark.
 * Single source of truth shared between apps/family-web and apps/family-mobile.
 */

export const LUMO_COLORS = {
  bg: "#EBF1FA",
  bgMuted: "#DCE9FC",
  surface: "#FFFFFF",
  surfaceElevated: "#EEF4FE",
  border: "#BFD6F8",
  borderStrong: "#8AB7F5",
  text: "#0F1D44",
  textSecondary: "#2B4070",
  textMuted: "#4B6294",
  accent: "#1E50CF",
  accentHover: "#1740AC",
  accentSoft: "#CBE1FF",
  onAccent: "#FFFFFF",
  accentBright: "#3B82F6",
  accentSky: "#60A5FA",
  accentDeep: "#1E3FA3",
  accentInk: "#1A46B8",
  safe: "#048A5E",
  safeSoft: "#C2F2DC",
  safeInk: "#046C4E",
  warn: "#C96A04",
  warnSoft: "#FCE4A6",
  warnInk: "#8F4403",
  danger: "#D91B44",
  dangerSoft: "#FFD6DE",
  dangerInk: "#B01436",
  power: "#0891B2",
  powerSoft: "#CFFAFE",
  powerInk: "#0E7490",
  offline: "#475569",
  offlineSoft: "#D2DCEB",
  offlineBadgeBg: "#334155",
  offlineBadgeFg: "#FFFFFF",
  offlineBadgeDot: "#E2E8F0",
  qrBg: "#FFFFFF",
  qrFg: "#0F1D44",
  coral: "#C83E1B",
} as const;

export type LumoColorPalette = { [K in keyof typeof LUMO_COLORS]: string };
export type ThemeMode = "light" | "dark" | "system";

export const LUMO_DARK_COLORS: LumoColorPalette = {
  bg: "#050914",
  bgMuted: "#1E2D4A",
  surface: "#111B2E",
  surfaceElevated: "#253759",
  border: "#263A60",
  borderStrong: "#3B588C",
  text: "#F8FAFF",
  textSecondary: "#C2D4EE",
  textMuted: "#8FA6CA",
  accent: "#2563EB",
  accentHover: "#3B82F6",
  accentSoft: "#193363",
  onAccent: "#FFFFFF",
  accentBright: "#60A5FA",
  accentSky: "#7CB9FF",
  accentDeep: "#1E3FA3",
  accentInk: "#7CB9FF",
  safe: "#10B981",
  safeSoft: "#0E3A2F",
  safeInk: "#4ADE80",
  warn: "#F59E0B",
  warnSoft: "#3E2B0C",
  warnInk: "#FCD34D",
  danger: "#F43F5E",
  dangerSoft: "#431426",
  dangerInk: "#FDA4AF",
  power: "#22D3EE",
  powerSoft: "#0E3647",
  powerInk: "#67E8F9",
  offline: "#94A3B8",
  offlineSoft: "#23314A",
  offlineBadgeBg: "#334155",
  offlineBadgeFg: "#F8FAFF",
  offlineBadgeDot: "#CBD5E1",
  qrBg: "#FFFFFF",
  qrFg: "#0F1D44",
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
