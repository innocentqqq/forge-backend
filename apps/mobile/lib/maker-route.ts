import { hasFiniteDistance } from './format';
import type { Printer } from './types';

/**
 * Shared params for `/maker/[id]`. Passing the current map centre and the
 * distance already shown on the source card keeps the profile's distance in
 * sync with the nearby list instead of falling back to "unavailable".
 */
export function makerRouteParams(
  printer: Printer,
  origin: { lat: number; lng: number },
) {
  return {
    id: printer.id,
    lat: String(origin.lat),
    lng: String(origin.lng),
    ...(hasFiniteDistance(printer.distance_km)
      ? { distanceKm: String(printer.distance_km) }
      : {}),
  };
}
