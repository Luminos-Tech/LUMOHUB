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
  themeReady: boolean;
  colors: LumoColorPalette;
  setMode: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = "lumo_theme_mode_v1";

const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  resolved: "light",
  isDark: false,
  themeReady: true,
  colors: LUMO_COLORS,
  setMode: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("light");
  const [themeReady, setThemeReady] = useState(false);

  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(THEME_STORAGE_KEY)
      .then((saved) => {
        if (!active) return;
        if (saved === "light" || saved === "dark" || saved === "system") {
          setModeState(saved);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setThemeReady(true);
      });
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
    <ThemeContext.Provider value={{ mode, resolved, isDark, themeReady, colors, setMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useLumoTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
