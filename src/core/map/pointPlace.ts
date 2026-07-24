import type { Place } from '../types';

/**
 * A basemap place label found under a long-press, distilled to what a Place
 * needs. Names/coords are read from the map's OWN rendered symbols, so a tapped
 * town keeps its real name for free (no extra geocoding request).
 */
export interface PointLabel {
  /** Settlement name read from a basemap place symbol (e.g. `Split`). */
  name: string;
  /** Country name, when the label carries one (usually absent on city labels). */
  country?: string;
  /** ISO 3166-1 alpha-2 code, when the label carries one. */
  countryCode?: string;
}

/** Human coordinate label for an unlabeled point, e.g. `43.5°N, 16.4°E`. */
export function coordinateLabel(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(1)}°${ns}, ${Math.abs(lon).toFixed(1)}°${ew}`;
}

/**
 * Build a lightweight 'pin' Place for an arbitrary long-pressed map point so it
 * flows through the same preview -> forecast -> detail machinery as any city.
 * The key is derived from coords rounded to ~100 m, so repeated presses on the
 * same spot reuse one preview instead of spawning a duplicate. When no basemap
 * label sat under the press, the name falls back to a plain coordinate string.
 */
export function buildPointPlace(lat: number, lon: number, label?: PointLabel): Place {
  const place: Place = {
    key: `pt:${lat.toFixed(3)},${lon.toFixed(3)}`,
    kind: 'pin',
    name: label?.name.trim() || coordinateLabel(lat, lon),
    country: label?.country?.trim() ?? '',
    population: 0,
    lat,
    lon,
  };
  const code = label?.countryCode?.trim().toUpperCase();
  if (code) place.countryCode = code;
  return place;
}
