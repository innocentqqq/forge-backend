import {
  StyleSheet as NativeStyleSheet,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useMemo } from 'react';
import {
  getThemeMode,
  resolveThemedColor,
  type ColorContext,
  type ForgePalette,
  type ThemeMode,
} from './theme';
import { useTheme } from './theme-context';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

const THEMED_COLOR = Symbol('themedColor');
type ThemedColor = {
  [THEMED_COLOR]: true;
  literal: string;
  context: ColorContext;
};

type PreparedValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ThemedColor
  | PreparedValue[]
  | { [key: string]: PreparedValue };

function asThemedColor(value: PreparedValue): ThemedColor | null {
  if (value && typeof value === 'object' && THEMED_COLOR in value) {
    return value as ThemedColor;
  }
  return null;
}

const TEXT_COLOR_PROPS = new Set(['color', 'tintColor']);
const BACKGROUND_COLOR_PROPS = new Set(['backgroundColor']);
const BORDER_COLOR_PROPS = new Set([
  'borderColor',
  'borderTopColor',
  'borderRightColor',
  'borderBottomColor',
  'borderLeftColor',
  'borderBlockColor',
  'borderBlockEndColor',
  'borderBlockStartColor',
  'borderInlineColor',
  'borderInlineEndColor',
  'borderInlineStartColor',
]);

function colorContextFor(prop: string | number): ColorContext {
  if (typeof prop !== 'string') return 'any';
  if (TEXT_COLOR_PROPS.has(prop)) return 'text';
  if (BACKGROUND_COLOR_PROPS.has(prop)) return 'background';
  if (BORDER_COLOR_PROPS.has(prop)) return 'border';
  return 'any';
}

/**
 * Replace palette literals with markers. The style tree is kept as data so it
 * can be materialized again when the mode changes.
 */
function prepare(value: unknown, context: ColorContext = 'any'): PreparedValue {
  if (typeof value === 'string') {
    return resolveThemedColor(value, context) === undefined
      ? value
      : ({ [THEMED_COLOR]: true, literal: value, context } satisfies ThemedColor);
  }

  if (Array.isArray(value)) {
    return value.map((item) => prepare(item, context));
  }

  if (value && typeof value === 'object') {
    const copy: Record<string, PreparedValue> = {};
    for (const [key, child] of Object.entries(value)) {
      copy[key] = prepare(child, colorContextFor(key));
    }
    return copy;
  }

  return value as PreparedValue;
}

/** Build a concrete style tree from the markers using the active palette. */
function materialize(value: PreparedValue): unknown {
  const themed = asThemedColor(value);
  if (themed) {
    return resolveThemedColor(themed.literal, themed.context) ?? themed.literal;
  }

  if (Array.isArray(value)) {
    return value.map(materialize);
  }

  if (value && typeof value === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      copy[key] = materialize(child);
    }
    return copy;
  }

  return value;
}

/**
 * Native React only pushes a style update when the style prop reference
 * changes. Getter-backed styles look unchanged to it, which is why theming
 * worked on web but left Expo Go with mixed colours. Each named style is now a
 * getter that returns a mode-specific object, so toggling the theme produces
 * new style identities and every native view repaints.
 */
function createThemedStyles<T extends NamedStyles<T>>(styles: T): T {
  const prepared = prepare(styles) as Record<string, PreparedValue>;
  const result: Record<string, unknown> = {};

  for (const key of Object.keys(prepared)) {
    const byMode = new Map<ThemeMode, unknown>();
    Object.defineProperty(result, key, {
      enumerable: true,
      configurable: true,
      get() {
        const mode = getThemeMode();
        if (!byMode.has(mode)) {
          byMode.set(mode, materialize(prepared[key]));
        }
        return byMode.get(mode);
      },
    });
  }

  return result as T;
}

/**
 * Drop-in StyleSheet replacement. It returns concrete objects per theme mode
 * instead of registering styles that React Native may cache and freeze.
 */
export const StyleSheet = {
  ...NativeStyleSheet,
  create: createThemedStyles,
};

/**
 * Creates styles from the palette supplied by React context. Use this for
 * component-local styles that need to be rebuilt when the mode changes.
 */
export function useThemedStyles<T>(
  factory: (palette: ForgePalette) => T,
): T {
  const { palette } = useTheme();
  return useMemo(() => factory(palette), [factory, palette]);
}
