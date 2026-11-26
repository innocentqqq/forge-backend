import React, { createContext, useContext, useMemo } from 'react';
import { colors, sectionPalettes } from './theme';

interface ThemeContextValue {
  colors: typeof colors;
  sectionPalettes: typeof sectionPalettes;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const value = useMemo(() => ({ colors, sectionPalettes }), []);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return value;
}
