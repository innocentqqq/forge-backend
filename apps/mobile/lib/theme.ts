/**
 * Forge design tokens.
 *
 * Blue industrial marketplace palette. All section palettes resolve to the
 * active light/dark palette, which is mutated by the theme provider so plain
 * StyleSheet objects can be recoloured without reloading the app.
 */

import { remapThemedStyles } from './theme-registry';

export type ResolvedTheme = 'light' | 'dark';

export interface ForgePalette {
  /** Page background. */
  bg: string;
  secondary: string;
  tertiary: string;
  /** Card / surface background. */
  surface: string;
  /** Default 1px card / input border. */
  border: string;
  /** Primary copy. */
  text: string;
  /** Secondary copy. */
  muted: string;
  /** Primary action colour. */
  accent: string;
  /** Raised panels and tab bars. */
  accentSoft: string;
  /** Quiet panels, chips and status pills. */
  surfaceSubtle: string;
  /** Links and secondary action labels. */
  link: string;
  /** Text on filled accent surfaces. */
  onAccent: string;
  track: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSurface: string;
  queued: string;
  printing: string;
}

const PALETTES: Record<ResolvedTheme, ForgePalette> = {
  dark: {
    bg: '#151719',
    secondary: '#F1F0EB',
    tertiary: '#222629',
    surface: '#222629',
    border: '#3A4043',
    text: '#F1F0EB',
    muted: '#8C969B',
    accent: '#0284C7',
    accentSoft: '#172A36',
    surfaceSubtle: '#1C1F21',
    link: '#38BDF8',
    onAccent: '#FFFFFF',
    track: '#3A4043',
    danger: '#E15D5D',
    dangerSoft: '#3A2626',
    success: '#79B88A',
    successSurface: '#2E4F38',
    queued: '#8C969B',
    printing: '#0284C7',
  },
  light: {
    bg: '#F8FAFC',
    secondary: '#0F172A',
    tertiary: '#FFFFFF',
    surface: '#FFFFFF',
    border: '#CBD5E1',
    text: '#0F172A',
    muted: '#64748B',
    accent: '#0284C7',
    accentSoft: '#E0F2FE',
    surfaceSubtle: '#F1F5F9',
    link: '#0369A1',
    onAccent: '#FFFFFF',
    track: '#CBD5E1',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    success: '#15803D',
    successSurface: '#DCFCE7',
    queued: '#64748B',
    printing: '#0284C7',
  },
};

export const colors: ForgePalette = { ...PALETTES.dark };

export const brand = {
  /** Primary action blue. */
  primary: '#0284C7',
  /** Primary copy. */
  secondary: '#F1F0EB',
  /** Card / surface graphite. */
  tertiary: '#222629',
} as const;

/** Legacy alias for files that still speak in raw tokens. */
export const forgeTokens = colors;

export type AppSection =
  | 'home'
  | 'orders'
  | 'profile'
  | 'dashboard'
  | 'jobs'
  | 'shop'
  | 'providers'
  | 'configure'
  | 'checkout'
  | 'messages';

export type SectionPalette = {
  /** Strong accent for icons, indicators and active states. */
  accent: string;
  /** Raised panel background. */
  soft: string;
  /** Heading colour on dark surfaces. */
  ink: string;
  /** Card background. */
  surface: string;
  /** Card border. */
  border: string;
};

function buildSectionPalettes(palette: ForgePalette): Record<AppSection, SectionPalette> {
  const section = (soft: string = palette.surfaceSubtle): SectionPalette => ({
    accent: palette.accent,
    soft,
    ink: palette.text,
    surface: palette.surface,
    border: palette.border,
  });

  return {
    home: section(),
    orders: section(),
    profile: section(),
    dashboard: section(),
    jobs: section(),
    shop: section(),
    providers: section(),
    configure: section(),
    checkout: section(),
    messages: section(),
  };
}

export const sectionPalettes: Record<AppSection, SectionPalette> =
  buildSectionPalettes(PALETTES.dark);

function paletteValues(
  palette: ForgePalette,
  sections: Record<AppSection, SectionPalette>,
): string[] {
  return [
    ...Object.values(palette),
    ...Object.values(sections).flatMap((entry) => Object.values(entry)),
  ];
}

/** Mutates the exported palette objects and refreshes registered styles. */
export function applyResolvedTheme(theme: ResolvedTheme): void {
  const nextPalette = PALETTES[theme];
  const nextSections = buildSectionPalettes(nextPalette);
  const previous = paletteValues(colors, sectionPalettes);
  const next = paletteValues(nextPalette, nextSections);
  const colorMap = new Map<string, string>();

  previous.forEach((from, index) => {
    const to = next[index];
    if (from !== to && !colorMap.has(from)) {
      colorMap.set(from, to);
    }
  });

  Object.assign(colors, nextPalette);
  for (const key of Object.keys(sectionPalettes) as AppSection[]) {
    Object.assign(sectionPalettes[key], nextSections[key]);
  }
  remapThemedStyles(colorMap);
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** Minimum touch target used by icon-only and compact controls. */
export const touchTarget = 44;

export const radius = {
  xs: 6,
  sm: 10,
  md: 12,
  pill: 999,
} as const;

/** Screen gutter used by the Figma frames. */
export const layout = {
  gutter: 16,
  headerHeight: 88,
  tabBarHeight: 72,
} as const;

/** Borders replace heavy shadows in the industrial system. */
export const shadow = {
  button: {
    shadowColor: '#000000',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  raised: {
    shadowColor: '#000000',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
} as const;
