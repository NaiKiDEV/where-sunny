import type { Place } from '../types';

export interface PointLabel {
  name: string;
  country?: string;
  countryCode?: string;
}

export function coordinateLabel(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(1)}°${ns}, ${Math.abs(lon).toFixed(1)}°${ew}`;
}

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
