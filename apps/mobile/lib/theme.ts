/**
 * Forge design tokens.
 *
 * The app has one fixed palette: white / blue / black. Styles use palette
 * tokens (and a small literal remapper) so every screen shares the same
 * colours without any runtime theme switching.
 */

export type ColorContext = 'text' | 'background' | 'border' | 'any';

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

const PALETTE: ForgePalette = {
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
};

const PALETTE_KEYS = Object.keys(PALETTE) as (keyof ForgePalette)[];

export const colors: ForgePalette = Object.freeze({ ...PALETTE });

export const brand = Object.freeze({
  primary: PALETTE.bg,
  secondary: PALETTE.secondary,
  tertiary: PALETTE.tertiary,
});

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

const SECTION_VALUES: SectionPalette = Object.freeze({
  accent: PALETTE.accent,
  soft: PALETTE.surfaceSubtle,
  ink: PALETTE.text,
  surface: PALETTE.surface,
  border: PALETTE.border,
});

export const sectionPalettes = Object.freeze(
  SECTION_KEYS.reduce(
    (result, section) => {
      result[section] = SECTION_VALUES;
      return result;
    },
    {} as Record<AppSection, SectionPalette>,
  ),
);

/**
 * A few literals are used as both ink and surface colours. Style property
 * context resolves that ambiguity: `color` prefers ink tokens,
 * `backgroundColor` prefers surface tokens, and border properties prefer
 * border tokens. All values come from the single fixed palette.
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
    const value = PALETTE[key];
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
  return key ? PALETTE[key] : undefined;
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
