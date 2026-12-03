/**
 * Forge design tokens.
 *
 * The app uses one white / blue / black palette. Styles use semantic tokens,
 * and `applyThemeMode` swaps the whole palette in place so every screen can
 * flip between light and dark without duplicating style sheets.
 *
 * Dark mode is a straight inversion of the brand roles:
 *   primary/background -> black, secondary -> the same blue, tertiary -> white.
 */

export type ColorContext = 'text' | 'background' | 'border' | 'any';
export type ThemeMode = 'light' | 'dark';

export interface ForgePalette {
  /** Primary surface. */
  bg: string;
  /** Secondary accent. */
  secondary: string;
  /** Tertiary ink. */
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

export const LIGHT_PALETTE: ForgePalette = {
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
  onAccent: '#FFFFFF',
  track: '#D4D4D8',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  success: '#15803D',
  successSurface: '#DCFCE7',
  queued: '#52525B',
  printing: '#0284C7',
};

export const DARK_PALETTE: ForgePalette = {
  bg: '#000000',
  secondary: '#0284C7',
  tertiary: '#FFFFFF',
  surface: '#000000',
  border: '#3F3F46',
  text: '#FFFFFF',
  muted: '#A1A1AA',
  accent: '#0284C7',
  accentSoft: '#0C4A6E',
  surfaceSubtle: '#18181B',
  link: '#0284C7',
  onAccent: '#FFFFFF',
  track: '#3F3F46',
  danger: '#F87171',
  dangerSoft: '#450A0A',
  success: '#4ADE80',
  successSurface: '#052E16',
  queued: '#A1A1AA',
  printing: '#0284C7',
};

const PALETTE_KEYS = Object.keys(LIGHT_PALETTE) as (keyof ForgePalette)[];

/**
 * A single mutable palette object is shared by every module. Mutating it keeps
 * existing imports valid and lets the live style getters resolve fresh values.
 */
export const colors: ForgePalette = { ...LIGHT_PALETTE };

export const brand = {
  primary: colors.bg,
  secondary: colors.secondary,
  tertiary: colors.tertiary,
};

/** Legacy alias for files that still speak in raw tokens. */
export const forgeTokens = colors;

let activeMode: ThemeMode = 'light';

/** Returns an immutable palette for render-time theme consumers. */
export function paletteFor(mode: ThemeMode): ForgePalette {
  return mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

export function getThemeMode(): ThemeMode {
  return activeMode;
}

/** Swap every semantic colour in place and keep brand aliases in sync. */
export function applyThemeMode(mode: ThemeMode): void {
  activeMode = mode;
  const next = paletteFor(mode);
  Object.assign(colors, next);

  brand.primary = colors.bg;
  brand.secondary = colors.secondary;
  brand.tertiary = colors.tertiary;

  SECTION_VALUES.accent = colors.accent;
  SECTION_VALUES.soft = colors.surfaceSubtle;
  SECTION_VALUES.ink = colors.text;
  SECTION_VALUES.surface = colors.surface;
  SECTION_VALUES.border = colors.border;
}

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

const SECTION_VALUES: SectionPalette = {
  accent: colors.accent,
  soft: colors.surfaceSubtle,
  ink: colors.text,
  surface: colors.surface,
  border: colors.border,
};

export const sectionPalettes = SECTION_KEYS.reduce(
  (result, section) => {
    result[section] = SECTION_VALUES;
    return result;
  },
  {} as Record<AppSection, SectionPalette>,
);

/**
 * A few literals are used as both ink and surface colours. Style property
 * context resolves that ambiguity: `color` prefers ink tokens,
 * `backgroundColor` prefers surface tokens, and border properties prefer
 * border tokens. All values come from the single active palette.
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
    const value = LIGHT_PALETTE[key];
    if (!map.has(value)) map.set(value, key);
  }
  COLOR_KEY_MAPS[context] = map;
}

/** Resolve a known palette literal to its canonical token value. */
export function resolveThemedColor(
  color: string,
  context: ColorContext = 'any',
): string | undefined {
  const key = COLOR_KEY_MAPS[context].get(color);
  return key ? colors[key] : undefined;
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
  headerHeight: 72,
  tabBarHeight: 72,
} as const;
