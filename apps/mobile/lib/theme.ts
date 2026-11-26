/**
 * Forge design tokens.
 *
 * The exported palette objects are immutable views over the internally active
 * palette. Switching theme swaps that palette and notifies the theme registry;
 * nothing is ever mutated, which matters because React Native freezes style
 * objects in development.
 */

import { notify } from './theme-registry';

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
    bg: '#000000',
    secondary: '#E8EAED',
    tertiary: '#111111',
    surface: '#101010',
    border: '#2A2A2A',
    text: '#FFFFFF',
    muted: '#9CA3AF',
    accent: '#0284C7',
    accentSoft: '#0B2A3A',
    surfaceSubtle: '#141414',
    link: '#38BDF8',
    onAccent: '#F8FAFC',
    track: '#2A2A2A',
    danger: '#E15D5D',
    dangerSoft: '#3A2626',
    success: '#79B88A',
    successSurface: '#2E4F38',
    queued: '#9CA3AF',
    printing: '#0284C7',
  },
  light: {
    bg: '#FFFFFF',
    secondary: '#111827',
    tertiary: '#FFFFFF',
    surface: '#FFFFFF',
    border: '#D4D4D8',
    text: '#000000',
    muted: '#52525B',
    accent: '#0284C7',
    accentSoft: '#E0F2FE',
    surfaceSubtle: '#F4F4F5',
    link: '#0369A1',
    onAccent: '#F8FAFC',
    track: '#D4D4D8',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    success: '#15803D',
    successSurface: '#DCFCE7',
    queued: '#52525B',
    printing: '#0284C7',
  },
};

let activePalette: ForgePalette = PALETTES.dark;

/**
 * Immutable live view. Reads performed during render (including inline styles)
 * always see the current palette, even when the exporter was imported earlier.
 */
export const colors: ForgePalette = {} as ForgePalette;
for (const key of Object.keys(PALETTES.dark) as (keyof ForgePalette)[]) {
  Object.defineProperty(colors, key, {
    enumerable: true,
    get: () => activePalette[key],
  });
}
Object.freeze(colors);

export const brand = {
  /** Primary action blue. */
  primary: '#0284C7',
  /** Primary copy. */
  secondary: '#FFFFFF',
  /** Card / surface graphite. */
  tertiary: '#101010',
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

const SECTION_KEYS: AppSection[] = [
  'home',
  'orders',
  'profile',
  'dashboard',
  'jobs',
  'shop',
  'providers',
  'configure',
  'checkout',
  'messages',
];

const SECTION_FIELD_KEYS: (keyof SectionPalette)[] = [
  'accent',
  'soft',
  'ink',
  'surface',
  'border',
];

function sectionColor(key: keyof SectionPalette, palette: ForgePalette): string {
  switch (key) {
    case 'accent':
      return palette.accent;
    case 'soft':
      return palette.surfaceSubtle;
    case 'ink':
      return palette.text;
    case 'surface':
      return palette.surface;
    case 'border':
      return palette.border;
  }
}

function createSectionPalette(): SectionPalette {
  const view = {} as SectionPalette;
  for (const key of SECTION_FIELD_KEYS) {
    Object.defineProperty(view, key, {
      enumerable: true,
      get: () => sectionColor(key, activePalette),
    });
  }
  return Object.freeze(view) as SectionPalette;
}

export const sectionPalettes: Record<AppSection, SectionPalette> =
  {} as Record<AppSection, SectionPalette>;
for (const section of SECTION_KEYS) {
  Object.defineProperty(sectionPalettes, section, {
    enumerable: true,
    value: createSectionPalette(),
  });
}
Object.freeze(sectionPalettes);

/**
 * Map a dark-palette literal to the palette key it came from. Section palettes
 * alias the same literals, so no separate map is needed for them.
 */
const DARK_COLOR_KEYS = new Map<string, keyof ForgePalette>();
for (const key of Object.keys(PALETTES.dark) as (keyof ForgePalette)[]) {
  const value = PALETTES.dark[key];
  if (!DARK_COLOR_KEYS.has(value)) DARK_COLOR_KEYS.set(value, key);
}

/**
 * Resolve a dark-palette colour literal against the active palette. Returns
 * undefined for literals that are not design tokens.
 */
export function resolveThemedColor(color: string): string | undefined {
  const key = DARK_COLOR_KEYS.get(color);
  return key ? activePalette[key] : undefined;
}

/** Swap the active palette and notify subscribers without mutating anything. */
export function applyResolvedTheme(theme: ResolvedTheme): void {
  activePalette = PALETTES[theme];
  notify();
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
