import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
// Installs the getter-based StyleSheet transform before any screen module runs.
import './themed-style-sheet';
import {
  applyTheme,
  colors,
  sectionPalettes,
  type ThemeMode,
} from './theme';
import { getVersion, subscribe as subscribeToThemeRegistry } from './theme-registry';

export type { ThemeMode } from './theme';

const THEME_KEY = 'forge.theme-mode';

interface ThemeSnapshot {
  mode: ThemeMode;
  version: number;
}

let modeState: ThemeMode = 'light';
applyTheme(modeState);

let cachedSnapshot: ThemeSnapshot = {
  mode: modeState,
  version: getVersion(),
};

function subscribe(listener: () => void): () => void {
  return subscribeToThemeRegistry(listener);
}

function getSnapshot(): ThemeSnapshot {
  const version = getVersion();
  if (cachedSnapshot.version !== version) {
    cachedSnapshot = { mode: modeState, version };
  }
  return cachedSnapshot;
}

function updateTheme(mode: ThemeMode): void {
  if (mode === modeState) return;
  modeState = mode;
  applyTheme(mode);
}

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: typeof colors;
  sectionPalettes: typeof sectionPalettes;
  setMode: (mode: ThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(THEME_KEY)
      .then((saved) => {
        if (mounted && isThemeMode(saved)) updateTheme(saved);
      })
      .catch(() => {
        // Keep the light default when the saved preference cannot be read.
      });
    return () => {
      mounted = false;
    };
  }, []);

  const setMode = useMemo(
    () => async (mode: ThemeMode) => {
      updateTheme(mode);
      try {
        await AsyncStorage.setItem(THEME_KEY, mode);
      } catch {
        // The in-memory selection still applies for this session.
      }
    },
    [],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode: current.mode,
      isDark: current.mode === 'dark',
      colors,
      sectionPalettes,
      setMode,
    }),
    [current, setMode],
  );

  return (
    <ThemeContext.Provider key={current.mode} value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return value;
}
