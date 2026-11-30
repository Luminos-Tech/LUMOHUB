import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import {
  LUMO_COLORS,
  LUMO_DARK_COLORS,
  type LumoColorPalette,
  type ThemeMode,
} from "@lumohub/family-shared";

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: "light" | "dark";
  isDark: boolean;
  colors: LumoColorPalette;
  setMode: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = "lumo_theme_mode_v1";

/** Cặp màu xem trước (nền + nhấn) cho thẻ chọn giao diện. */
export const THEME_SWATCH_PREVIEWS: Record<ThemeMode, { bg: string; accent: string; bg2: string; accent2: string }> = {
  light: { bg: LUMO_COLORS.bg, accent: LUMO_COLORS.accent, bg2: LUMO_COLORS.surface, accent2: LUMO_COLORS.accentSky },
  dark: { bg: LUMO_DARK_COLORS.bg, accent: LUMO_DARK_COLORS.accent, bg2: LUMO_DARK_COLORS.surface, accent2: LUMO_DARK_COLORS.accentSky },
  system: { bg: LUMO_COLORS.bg, accent: LUMO_COLORS.accent, bg2: LUMO_DARK_COLORS.bg, accent2: LUMO_DARK_COLORS.accent },
};

const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  resolved: "light",
  isDark: false,
  colors: LUMO_COLORS,
  setMode: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("light");

  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(THEME_STORAGE_KEY)
      .then((saved) => {
        if (!active) return;
        if (saved === "light" || saved === "dark" || saved === "system") {
          setModeState(saved);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void SecureStore.setItemAsync(THEME_STORAGE_KEY, next).catch(() => {});
  }, []);

  const resolved: "light" | "dark" =
    mode === "dark" ? "dark" : mode === "system" && systemScheme === "dark" ? "dark" : "light";
  const isDark = resolved === "dark";
  const colors = isDark ? LUMO_DARK_COLORS : LUMO_COLORS;

  const toggleTheme = useCallback(() => {
    setMode(isDark ? "light" : "dark");
  }, [isDark, setMode]);

  return (
    <ThemeContext.Provider value={{ mode, resolved, isDark, colors, setMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useLumoTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
