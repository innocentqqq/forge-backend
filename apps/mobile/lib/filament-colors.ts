export interface FilamentSwatch {
  name: string;
  /** Swatch button fill color shown in the picker. */
  hex: string;
  /** Swatch border color in light mode. */
  border: string;
  /** Physically calibrated 3D material color so facets stay legible under PBR lighting. */
  modelHex: string;
}

export const FILAMENT_SWATCHES: readonly FilamentSwatch[] = [
  { name: 'White', hex: '#FFFFFF', border: '#0066FF', modelHex: '#E4E9F2' },
  { name: 'Black', hex: '#000000', border: '#000000', modelHex: '#2A313C' },
  { name: 'Blue', hex: '#5261FF', border: '#5261FF', modelHex: '#4C5EFF' },
  { name: 'Red', hex: '#FF0000', border: '#FF0000', modelHex: '#E03131' },
  { name: 'Green', hex: '#00CE1F', border: '#00CE1F', modelHex: '#18B84E' },
  { name: 'Orange', hex: '#FF7700', border: '#FF7700', modelHex: '#F97316' },
];

/**
 * Maps a filament color name (e.g. "Red", "White") or a valid CSS hex string
 * to a PBR-friendly 3D material hex color. Returns undefined when unset.
 */
export function resolveFilamentModelColor(color: string | null | undefined): string | undefined {
  if (!color?.trim()) return undefined;
  const trimmed = color.trim();
  const match = FILAMENT_SWATCHES.find(
    (swatch) => swatch.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (match) return match.modelHex;
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) return trimmed;
  return undefined;
}
