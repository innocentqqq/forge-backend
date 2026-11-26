/**
 * Forge design tokens.
 *
 * Two fixed palettes: light is white / blue / black, dark is black / blue /
 * white. Switching only swaps the active palette; palette views and styles use
 * live getters, so nothing is ever mutated and React Native's frozen styles
 * stay safe.
 */

import { notify } from './theme-registry';

export type ThemeMode = 'light' | 'dark';
export type ColorContext = 'text' | 'background' | 'border' | 'any';

export interface ForgePalette {
  /** Primary surface. White in light mode, black in dark mode. */
  bg: string;
  /** Secondary accent. Blue in both modes. */
  secondary: string;
  /** Tertiary ink. Black in light mode, white in dark mode. */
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

const PALETTES: Record<ThemeMode, ForgePalette> = {
  light: {
    bg: '#FFFFFF',
    secondary: '#0284C7',
    tertiary: '#000000',
    surface: '#FFFFFF',
    border: '#D4D4D8',
    text: '#000000',
    muted: '#52525B',
    accent: '#0284C7',
    accentSoft: '#E0F2FE',
    surfaceSubtle: '#F4F4F5',
    link: '#0284C7',
    onAccent: '#F8FAFC',
    track: '#D4D4D8',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    success: '#15803D',
    successSurface: '#DCFCE7',
    queued: '#52525B',
    printing: '#0284C7',
  },
  dark: {
    bg: '#000000',
    secondary: '#0284C7',
    tertiary: '#FFFFFF',
    surface: '#000000',
    border: '#2A2A2A',
    text: '#FFFFFF',
    muted: '#FFFFFF',
    accent: '#0284C7',
    accentSoft: '#000000',
    surfaceSubtle: '#000000',
    link: '#0284C7',
    onAccent: '#F8FAFC',
    track: '#000000',
    danger: '#F87171',
    dangerSoft: '#000000',
    success: '#4ADE80',
    successSurface: '#000000',
    queued: '#FFFFFF',
    printing: '#0284C7',
  },
};

const PALETTE_KEYS = Object.keys(PALETTES.light) as (keyof ForgePalette)[];

let activeMode: ThemeMode = 'light';
let activePalette: ForgePalette = PALETTES[activeMode];

/** Immutable live view over the active palette. */
export const colors: ForgePalette = {} as ForgePalette;
for (const key of PALETTE_KEYS) {
  Object.defineProperty(colors, key, {
    enumerable: true,
    get: () => activePalette[key],
  });
}
Object.freeze(colors);

export const brand = {} as {
  primary: string;
  secondary: string;
  tertiary: string;
};
Object.defineProperties(brand, {
  primary: { enumerable: true, get: () => colors.bg },
  secondary: { enumerable: true, get: () => colors.secondary },
  tertiary: { enumerable: true, get: () => colors.tertiary },
});
Object.freeze(brand);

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
  accent: string;
  soft: string;
  ink: string;
  surface: string;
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
  for (const key of ['accent', 'soft', 'ink', 'surface', 'border'] as const) {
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
 * Some literals exist in both palettes with different meanings (white is a
 * background in light mode and text in dark mode). Style property context
 * resolves that ambiguity: `color` prefers ink tokens, `backgroundColor`
 * prefers surface tokens, and border properties prefer border tokens.
 */
const CONTEXT_PRIORITY: Record<ColorContext, (keyof ForgePalette)[]> = {
  text: [
    'text',
    'tertiary',
    'muted',
    'link',
    'onAccent',
    'danger',
    'success',
    'queued',
    'accent',
    'secondary',
    'printing',
    ...PALETTE_KEYS,
  ],
  background: [
    'bg',
    'surface',
    'surfaceSubtle',
    'accentSoft',
    'accent',
    'secondary',
    'dangerSoft',
    'successSurface',
    'danger',
    'success',
    'track',
    'border',
    ...PALETTE_KEYS,
  ],
  border: ['border', 'track', 'accent', 'secondary', ...PALETTE_KEYS],
  any: PALETTE_KEYS,
};

const COLOR_KEY_MAPS = {} as Record<
  ColorContext,
  Map<string, keyof ForgePalette>
>;
for (const context of ['text', 'background', 'border', 'any'] as const) {
  const map = new Map<string, keyof ForgePalette>();
  for (const key of CONTEXT_PRIORITY[context]) {
    for (const value of [PALETTES.dark[key], PALETTES.light[key]]) {
      if (!map.has(value)) map.set(value, key);
    }
  }
  COLOR_KEY_MAPS[context] = map;
}

/** Resolve a palette literal against the active theme and style property. */
export function resolveThemedColor(
  color: string,
  context: ColorContext = 'any',
): string | undefined {
  const key = COLOR_KEY_MAPS[context].get(color);
  return key ? activePalette[key] : undefined;
}

/** Swap the active palette and notify subscribers without mutating anything. */
export function applyTheme(mode: ThemeMode): void {
  if (mode === activeMode) return;
  activeMode = mode;
  activePalette = PALETTES[mode];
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
