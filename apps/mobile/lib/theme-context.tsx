import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
// Installs the getter-based StyleSheet transform before any screen module runs.
import './themed-style-sheet';
import {
  applyResolvedTheme,
  colors,
  sectionPalettes,
  type ResolvedTheme,
} from './theme';
import {
  getVersion,
  subscribe as subscribeToThemeRegistry,
} from './theme-registry';

export type ThemeMode = 'light' | 'dark' | 'system';

const THEME_KEY = 'forge.theme-mode';

interface ThemeSnapshot {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  version: number;
}

type Scheme = ColorSchemeName | null;

function resolvedFor(mode: ThemeMode, scheme: Scheme): ResolvedTheme {
  if (mode !== 'system') return mode;
  return scheme === 'light' ? 'light' : 'dark';
}

function systemScheme(): Scheme {
  return Appearance.getColorScheme?.() ?? null;
}

let modeState: ThemeMode = 'system';
let resolvedState: ResolvedTheme = resolvedFor(modeState, systemScheme());

// Palette changes happen outside React. The registry version is the single
// signal for useSyncExternalStore; the keyed provider below remounts children
// once the palette has already been swapped.
applyResolvedTheme(resolvedState);

let cachedSnapshot: ThemeSnapshot = {
  mode: modeState,
  resolved: resolvedState,
  version: getVersion(),
};

let subscriberCount = 0;
let appearanceSubscription: { remove: () => void } | null = null;

function updateTheme(nextMode: ThemeMode, scheme: Scheme = systemScheme()): void {
  const nextResolved = resolvedFor(nextMode, scheme);
  if (nextMode === modeState && nextResolved === resolvedState) return;

  modeState = nextMode;
  resolvedState = nextResolved;
  applyResolvedTheme(resolvedState);
}

export function setThemeMode(mode: ThemeMode): void {
  updateTheme(mode);
  void AsyncStorage.setItem(THEME_KEY, mode).catch(() => {
    // The in-memory selection still applies for this session.
  });
}

function hydrateThemeMode(mode: ThemeMode): void {
  updateTheme(mode);
}

function subscribe(listener: () => void): () => void {
  const unsubscribeRegistry = subscribeToThemeRegistry(listener);
  subscriberCount += 1;

  if (!appearanceSubscription) {
    appearanceSubscription = Appearance.addChangeListener(({ colorScheme }) => {
      if (modeState !== 'system') return;
      updateTheme('system', colorScheme);
    });
  }

  return () => {
    unsubscribeRegistry();
    subscriberCount -= 1;
    if (subscriberCount === 0) {
      appearanceSubscription?.remove();
      appearanceSubscription = null;
    }
  };
}

function getSnapshot(): ThemeSnapshot {
  const version = getVersion();
  if (cachedSnapshot.version !== version) {
    cachedSnapshot = {
      mode: modeState,
      resolved: resolvedState,
      version,
    };
  }
  return cachedSnapshot;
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
