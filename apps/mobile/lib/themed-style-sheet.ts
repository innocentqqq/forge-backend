import {
  StyleSheet as NativeStyleSheet,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { resolveThemedColor, type ColorContext } from './theme';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

const THEMED_COLOR = Symbol('themedColor');
type ThemedColor = {
  [THEMED_COLOR]: true;
  literal: string;
  context: ColorContext;
};

function asThemedColor(value: unknown): ThemedColor | null {
  if (value && typeof value === 'object' && THEMED_COLOR in value) {
    return value as ThemedColor;
  }
  return null;
}

function defineColorGetter(
  target: object,
  key: string | number,
  themed: ThemedColor,
): void {
  Object.defineProperty(target, key, {
    enumerable: true,
    configurable: true,
    get: () => resolveThemedColor(themed.literal, themed.context),
  });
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
 * Copy a style tree, turning palette literals into live getters. The source
 * objects are never mutated, so React Native's dev-time frozen styles are safe.
 */
function prepare(value: unknown, context: ColorContext = 'any'): unknown {
  if (typeof value === 'string') {
    return resolveThemedColor(value, context) === undefined
      ? value
      : { [THEMED_COLOR]: true, literal: value, context };
  }

  if (Array.isArray(value)) {
    const copy = new Array<unknown>(value.length);
    value.forEach((item, index) => {
      const prepared = prepare(item, context);
      const themed = asThemedColor(prepared);
      if (themed) defineColorGetter(copy, index, themed);
      else copy[index] = prepared;
    });
    return copy;
  }

  if (value && typeof value === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      const prepared = prepare(child, colorContextFor(key));
      const themed = asThemedColor(prepared);
      if (themed) defineColorGetter(copy, key, themed);
      else copy[key] = prepared;
    }
    return copy;
  }

  return value;
}

function createThemedStyles<T extends NamedStyles<T>>(styles: T): T {
  return prepare(styles) as T;
}

/**
 * Drop-in StyleSheet replacement. It returns plain objects with live colour
 * getters instead of registering styles for in-place remaps, which fail
 * because React Native freezes style rules in development.
 */
export const StyleSheet = {
  ...NativeStyleSheet,
  create: createThemedStyles,
};

/* A few screens still import StyleSheet directly from react-native. Route them
 * through the same transform so every screen uses the fixed Forge palette. */
if (NativeStyleSheet.create !== createThemedStyles) {
  (NativeStyleSheet as { create: typeof NativeStyleSheet.create }).create =
    createThemedStyles as typeof NativeStyleSheet.create;
}
