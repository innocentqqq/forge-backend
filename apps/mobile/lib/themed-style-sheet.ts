/**
 * Single StyleSheet import path used by the app.
 *
 * The palette is now fixed (white / blue / black), so React Native's own
 * StyleSheet is sufficient. This module stays as the stable import path and
 * re-exports the native API rather than rewriting styles at runtime.
 */
export { StyleSheet } from 'react-native';
