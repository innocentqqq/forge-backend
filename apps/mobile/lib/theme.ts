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
  bg: '#F6FAFF',
  secondary: '#0B57D0',
  tertiary: '#0B1F33',
  surface: '#FFFFFF',
  border: '#C5D7EE',
  text: '#0B1F33',
  muted: '#4E647D',
  accent: '#0B57D0',
  accentSoft: '#DCEBFF',
  surfaceSubtle: '#EDF4FF',
  link: '#0B57D0',
  onAccent: '#FFFFFF',
  track: '#C5D7EE',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  success: '#15803D',
  successSurface: '#DCFCE7',
  queued: '#4E647D',
  printing: '#0B57D0',
};

export const DARK_PALETTE: ForgePalette = {
  bg: '#07131F',
  secondary: '#A8C7FA',
  tertiary: '#F4F8FF',
  surface: '#0D1E30',
  border: '#23415F',
  text: '#F4F8FF',
  muted: '#A8C0D8',
  accent: '#A8C7FA',
  accentSoft: '#123457',
  surfaceSubtle: '#10263D',
  link: '#A8C7FA',
  onAccent: '#07131F',
  track: '#23415F',
  danger: '#F87171',
  dangerSoft: '#450A0A',
  success: '#4ADE80',
  successSurface: '#052E16',
  queued: '#A8C0D8',
  printing: '#A8C7FA',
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

  const nextSections = sectionPalettesFor(mode);
  for (const key of SECTION_KEYS) {
    Object.assign(sectionPalettes[key], nextSections[key]);
  }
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

/** Requested brand ramp used to distinguish sections while staying cohesive. */
export const brandRamp = {
  deep: '#0B57D0',
  mid: '#A8C7FA',
  dark: '#004A77',
} as const;

const LIGHT_SECTION_PALETTES: Record<AppSection, SectionPalette> = {
  home: { accent: brandRamp.deep, soft: '#E8F1FF', ink: brandRamp.dark, surface: '#FFFFFF', border: '#B9D3F7' },
  orders: { accent: brandRamp.dark, soft: '#E3EEF8', ink: brandRamp.dark, surface: '#FFFFFF', border: '#A8C7E3' },
  profile: { accent: brandRamp.deep, soft: '#EDF4FF', ink: '#0B1F33', surface: '#FFFFFF', border: '#C5D7EE' },
  dashboard: { accent: brandRamp.dark, soft: '#DDEBFA', ink: brandRamp.dark, surface: '#FFFFFF', border: '#A8C7E3' },
  jobs: { accent: brandRamp.deep, soft: '#E8F1FF', ink: brandRamp.dark, surface: '#FFFFFF', border: '#B9D3F7' },
  shop: { accent: '#2F7AE5', soft: '#EAF2FF', ink: brandRamp.dark, surface: '#FFFFFF', border: '#BFD6F6' },
  providers: { accent: brandRamp.deep, soft: '#E6F0FF', ink: brandRamp.dark, surface: '#FFFFFF', border: '#AFCBF2' },
  configure: { accent: '#2F7AE5', soft: '#EEF5FF', ink: brandRamp.dark, surface: '#FFFFFF', border: '#C7DAF5' },
  checkout: { accent: brandRamp.dark, soft: '#E1EDF9', ink: brandRamp.dark, surface: '#FFFFFF', border: '#9FC0E0' },
  messages: { accent: brandRamp.deep, soft: '#EAF2FF', ink: brandRamp.dark, surface: '#FFFFFF', border: '#B9D3F7' },
};

const DARK_SECTION_PALETTES: Record<AppSection, SectionPalette> = {
  home: { accent: brandRamp.mid, soft: '#102A45', ink: '#EAF2FF', surface: '#0D1E30', border: '#2A527A' },
  orders: { accent: '#8FB8EE', soft: '#0F243B', ink: '#EAF2FF', surface: '#0D1E30', border: '#2E5A86' },
  profile: { accent: brandRamp.mid, soft: '#112C49', ink: '#F4F8FF', surface: '#0D1E30', border: '#2A527A' },
  dashboard: { accent: '#8FB8EE', soft: '#0E2238', ink: '#EAF2FF', surface: '#0D1E30', border: '#2E5A86' },
  jobs: { accent: brandRamp.mid, soft: '#102A45', ink: '#EAF2FF', surface: '#0D1E30', border: '#2A527A' },
  shop: { accent: '#B8D4FB', soft: '#122E4B', ink: '#F4F8FF', surface: '#0D1E30', border: '#345F89' },
  providers: { accent: brandRamp.mid, soft: '#102843', ink: '#EAF2FF', surface: '#0D1E30', border: '#2A527A' },
  configure: { accent: '#B8D4FB', soft: '#122D4A', ink: '#F4F8FF', surface: '#0D1E30', border: '#345F89' },
  checkout: { accent: '#8FB8EE', soft: '#0F243B', ink: '#EAF2FF', surface: '#0D1E30', border: '#2E5A86' },
  messages: { accent: brandRamp.mid, soft: '#102A45', ink: '#EAF2FF', surface: '#0D1E30', border: '#2A527A' },
};

function sectionPalettesFor(mode: ThemeMode): Record<AppSection, SectionPalette> {
  return mode === 'dark' ? DARK_SECTION_PALETTES : LIGHT_SECTION_PALETTES;
}

export const sectionPalettes = SECTION_KEYS.reduce(
  (result, section) => {
    result[section] = { ...LIGHT_SECTION_PALETTES[section] };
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

type SectionColorField = keyof SectionPalette;

const SECTION_FIELD_PRIORITY: Record<ColorContext, SectionColorField[]> = {
  text: ['ink', 'accent', 'border', 'soft', 'surface'],
  background: ['soft', 'surface', 'accent', 'border', 'ink'],
  border: ['border', 'accent', 'soft', 'surface', 'ink'],
  any: ['accent', 'soft', 'ink', 'surface', 'border'],
};

const SECTION_COLOR_MAPS = {} as Record<
  ColorContext,
  Map<string, { section: AppSection; field: SectionColorField }>
>;
for (const context of ['text', 'background', 'border', 'any'] as const) {
  const map = new Map<string, { section: AppSection; field: SectionColorField }>();
  for (const field of SECTION_FIELD_PRIORITY[context]) {
    for (const section of SECTION_KEYS) {
      const value = LIGHT_SECTION_PALETTES[section][field];
      if (!map.has(value)) map.set(value, { section, field });
    }
  }
  SECTION_COLOR_MAPS[context] = map;
}

/** Resolve a known palette or section-palette literal to its active mode value. */
export function resolveThemedColor(
  color: string,
  context: ColorContext = 'any',
): string | undefined {
  const key = COLOR_KEY_MAPS[context].get(color);
  if (key) return colors[key];
  const sectionHit = SECTION_COLOR_MAPS[context].get(color);
  if (sectionHit) return sectionPalettes[sectionHit.section][sectionHit.field];
  return undefined;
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
