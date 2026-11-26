/**
 * Forge design tokens.
 *
 * One fixed palette: primary is white, secondary is blue, tertiary is black.
 * There is no light/dark setting, so colours are plain immutable values and
 * StyleSheet objects never need to be rewritten at runtime.
 */

export interface ForgePalette {
  /** Primary page background. White. */
  bg: string;
  /** Secondary accent. Blue. */
  secondary: string;
  /** Tertiary copy. Black. */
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

const PALETTE: ForgePalette = Object.freeze({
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
  queued: '#64748B',
  printing: '#0284C7',
});

export const colors: ForgePalette = PALETTE;

export const brand = {
  /** Primary surface. */
  primary: '#FFFFFF',
  /** Secondary accent. */
  secondary: '#0284C7',
  /** Tertiary ink. */
  tertiary: '#000000',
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
  /** Heading colour on surfaces. */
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

function createSectionPalette(): SectionPalette {
  return Object.freeze({
    accent: colors.accent,
    soft: colors.surfaceSubtle,
    ink: colors.text,
    surface: colors.surface,
    border: colors.border,
  });
}

export const sectionPalettes: Record<AppSection, SectionPalette> = (() => {
  const view = {} as Record<AppSection, SectionPalette>;
  for (const section of SECTION_KEYS) {
    view[section] = createSectionPalette();
  }
  return Object.freeze(view);
})();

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
