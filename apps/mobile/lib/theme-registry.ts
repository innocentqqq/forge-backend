/**
 * Registry for style objects that were created with the themed StyleSheet
 * wrapper. Theme changes rewrite stored colour literals in place, so screens
 * pick up the new palette on the next React render without a reload.
 */

export type ThemeColorMap = Map<string, string>;

const registeredStyles = new Set<object>();
let remapListener: (() => void) | null = null;

export function registerThemedStyle(style: object): void {
  registeredStyles.add(style);
}

export function setThemeRemapListener(listener: (() => void) | null): void {
  remapListener = listener;
}

function remap(value: unknown, colors: ThemeColorMap): unknown {
  if (typeof value === 'string') {
    return colors.get(value) ?? value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => remap(item, colors));
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      (value as Record<string, unknown>)[key] = remap(child, colors);
    }
  }
  return value;
}

export function remapThemedStyles(colors: ThemeColorMap): void {
  if (colors.size > 0) {
    for (const style of registeredStyles) {
      remap(style, colors);
    }
  }
  remapListener?.();
}
