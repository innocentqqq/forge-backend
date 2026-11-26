import {
  StyleSheet as NativeStyleSheet,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { registerThemedStyle } from './theme-registry';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Drop-in replacement for React Native's StyleSheet. The native helper freezes
 * style rules in development, so themed styles are returned as plain objects
 * and registered for in-place colour remapping when the theme changes.
 */
export const StyleSheet = {
  ...NativeStyleSheet,
  create<T extends NamedStyles<T>>(styles: T): T {
    for (const rule of Object.values(styles)) {
      if (rule && typeof rule === 'object') {
        registerThemedStyle(rule);
      }
    }
    return styles;
  },
};
