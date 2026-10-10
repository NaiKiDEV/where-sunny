import type { Place } from '../types';
import { fromBase64Url, round, toBase64Url } from './base64url';

interface SharePlacePayload {
  v: 1;
  k?: string;
  n: string;
  c: string;
  cc?: string;
  la: number;
  lo: number;
  e?: number;
}

export function encodePlace(place: Place): string {
  const payload: SharePlacePayload = {
    v: 1,
    k: place.key,
    n: place.name,
    c: place.country,
    la: round(place.lat),
    lo: round(place.lon),
    ...(place.elevation !== undefined ? { e: Math.round(place.elevation) } : {}),
    ...(place.countryCode ? { cc: place.countryCode } : {}),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeSharedPlace(param: string): Place | null {
  try {
    const data = JSON.parse(fromBase64Url(param)) as SharePlacePayload;
    if (data.v !== 1) return null;
    if (typeof data.n !== 'string' || !data.n.trim()) return null;
    if (!Number.isFinite(data.la) || !Number.isFinite(data.lo)) return null;

    const key = typeof data.k === 'string' && data.k ? data.k : `s${data.la}_${data.lo}`;
    return {
      key,
      kind: 'pin',
      name: data.n,
      country: typeof data.c === 'string' ? data.c : '',
      lat: data.la,
      lon: data.lo,
      population: 0,
      ...(typeof data.e === 'number' && Number.isFinite(data.e) ? { elevation: data.e } : {}),
      ...(typeof data.cc === 'string' && data.cc ? { countryCode: data.cc } : {}),
    };
  } catch {
    return null;
  }
}
