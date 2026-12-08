import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SystemUI from "expo-system-ui";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Appearance } from "react-native";
import {
  applyThemeMode,
  colors,
  paletteFor,
  type ForgePalette,
  type ThemeMode,
} from "./theme";

const STORAGE_KEY = "forge.theme-mode.v1";

interface ThemeContextValue {
  mode: ThemeMode;
  /** Immutable render palette. Use this for new native styles. */
  palette: ForgePalette;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Owns the in-app appearance setting and keeps the shared palette in sync. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemInitial: ThemeMode =
    Appearance.getColorScheme() === "dark" ? "dark" : "light";
  const [mode, setModeState] = useState<ThemeMode>(() => {
    applyThemeMode(systemInitial);
    return systemInitial;
  });

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!mounted) return;
        const restored: ThemeMode =
          stored === "dark" || stored === "light" ? stored : systemInitial;
        applyThemeMode(restored);
        setModeState(restored);
      })
      .catch(() => {
        // A storage failure simply keeps the current palette.
      });
    return () => {
      mounted = false;
    };
  }, [systemInitial]);

  const setMode = useCallback((next: ThemeMode) => {
    applyThemeMode(next);
    setModeState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {
      // The palette still changes for this session if persistence fails.
    });
  }, []);

  // Keep the native root view in sync so overscroll and Android navigation
  // never flash the opposite theme. The call is a no-op on web.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {
      // Older Expo Go builds may not expose SystemUI; the app palette still works.
    });
  }, [mode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      palette: paletteFor(mode),
      setMode,
      toggleMode: () => setMode(mode === "dark" ? "light" : "dark"),
    }),
    [mode, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return value;
}
