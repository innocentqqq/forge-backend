import {
  StyleSheet as NativeStyleSheet,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { resolveThemedColor } from './theme';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

const THEMED_COLOR = Symbol('themedColor');
type ThemedColor = { [THEMED_COLOR]: true; dark: string };

function asThemedColor(value: unknown): ThemedColor | null {
  if (value && typeof value === 'object' && THEMED_COLOR in value) {
    return value as ThemedColor;
  }
  return null;
}

function defineColorGetter(target: object, key: string | number, dark: string): void {
  Object.defineProperty(target, key, {
    enumerable: true,
    configurable: true,
    get: () => resolveThemedColor(dark),
  });
}

/**
 * Copy a style tree, turning dark-palette colour literals into live getters.
 * The source objects are never touched, so frozen React Native styles are safe.
 */
function prepare(value: unknown): unknown {
  if (typeof value === 'string') {
    return resolveThemedColor(value) === undefined
      ? value
      : { [THEMED_COLOR]: true, dark: value };
  }

  if (Array.isArray(value)) {
    const copy = new Array<unknown>(value.length);
    value.forEach((item, index) => {
      const prepared = prepare(item);
      const themed = asThemedColor(prepared);
      if (themed) {
        defineColorGetter(copy, index, themed.dark);
      } else {
        copy[index] = prepared;
      }
    });
    return copy;
  }

  if (value && typeof value === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      const prepared = prepare(child);
      const themed = asThemedColor(prepared);
      if (themed) {
        defineColorGetter(copy, key, themed.dark);
      } else {
        copy[key] = prepared;
      }
    }
    return copy;
  }

  return value;
}

function createThemedStyles<T extends NamedStyles<T>>(styles: T): T {
  return prepare(styles) as T;
}

/**
 * Drop-in replacement for React Native's StyleSheet. It returns plain objects
 * with live colour getters instead of registering styles for in-place remaps,
 * which fail because React Native freezes style rules in development.
 */
export const StyleSheet = {
  ...NativeStyleSheet,
  create: createThemedStyles,
};

/*
 * A few screens still import StyleSheet directly from react-native. Route them
 * through the same transform so switching theme recolours the whole app. This
 * only replaces the identity-style `create` method; it does not mutate styles.
 */
if (NativeStyleSheet.create !== createThemedStyles) {
  (NativeStyleSheet as { create: typeof NativeStyleSheet.create }).create =
    createThemedStyles as typeof NativeStyleSheet.create;
}
