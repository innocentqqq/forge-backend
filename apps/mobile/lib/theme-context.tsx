import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
import {
  applyResolvedTheme,
  colors,
  sectionPalettes,
  type ResolvedTheme,
} from './theme';

export type ThemeMode = 'light' | 'dark' | 'system';

const THEME_KEY = 'forge.theme-mode';

interface ThemeSnapshot {
  mode: ThemeMode;
  resolved: ResolvedTheme;
}

type Scheme = ColorSchemeName | null;

function resolvedFor(mode: ThemeMode, scheme: Scheme): ResolvedTheme {
  if (mode !== 'system') return mode;
  return scheme === 'light' ? 'light' : 'dark';
}

function systemScheme(): Scheme {
  return Appearance.getColorScheme?.() ?? null;
}

// The palette is applied outside React so keyed providers remount only after
// the shared StyleSheet entries have already been recoloured.
let snapshot: ThemeSnapshot = {
  mode: 'system',
  resolved: resolvedFor('system', systemScheme()),
};
applyResolvedTheme(snapshot.resolved);

const listeners = new Set<() => void>();
let appearanceSubscription: { remove: () => void } | null = null;

function notify(next: ThemeSnapshot) {
  if (next.mode === snapshot.mode && next.resolved === snapshot.resolved) return;
  snapshot = next;
  applyResolvedTheme(snapshot.resolved);
  for (const listener of listeners) listener();
}

export function setThemeMode(mode: ThemeMode): void {
  notify({ mode, resolved: resolvedFor(mode, systemScheme()) });
  void AsyncStorage.setItem(THEME_KEY, mode).catch(() => {
    // The in-memory selection still applies for this session.
  });
}

function hydrateThemeMode(mode: ThemeMode): void {
  notify({ mode, resolved: resolvedFor(mode, systemScheme()) });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!appearanceSubscription) {
    appearanceSubscription = Appearance.addChangeListener(({ colorScheme }) => {
      if (snapshot.mode !== 'system') return;
      notify({ mode: 'system', resolved: resolvedFor('system', colorScheme) });
    });
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      appearanceSubscription?.remove();
      appearanceSubscription = null;
    }
  };
}

function getSnapshot(): ThemeSnapshot {
  return snapshot;
}

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ResolvedTheme;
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
        if (mounted && isThemeMode(saved)) hydrateThemeMode(saved);
      })
      .catch(() => {
        // Keep the system default when the saved preference cannot be read.
      });
    return () => {
      mounted = false;
    };
  }, []);

  const setMode = useMemo(
    () => async (mode: ThemeMode) => {
      setThemeMode(mode);
    },
    [],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode: current.mode,
      resolved: current.resolved,
      isDark: current.resolved === 'dark',
      colors,
      sectionPalettes,
      setMode,
    }),
    [current, setMode],
  );

  return (
    <ThemeContext.Provider key={current.resolved} value={value}>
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
