import type { Origin } from '../types';
import { orderedStops, stopDay, stopSeq, type Trip, type TripStop } from './trip';


const COORD_DECIMALS = 3;
const PAYLOAD_VERSION = 2;

interface SharePlace {
  k: string;
  n: string;
  c: string;
  
  cc?: string;
  la: number;
  lo: number;
  e?: number;
  
  d?: number;
  
  q?: number;
}

interface ShareTrip {
  v: number;
  n: string;
  o?: { n: string; la: number; lo: number };
  s: SharePlace[];
}

export interface SharedTripData {
  name: string;
  origin?: Origin;
  stops: TripStop[];
}

function round(value: number): number {
  return Number(value.toFixed(COORD_DECIMALS));
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(param: string): string {
  const binary = atob(param.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeTrip(trip: Trip): string {
  
  
  const ordered = orderedStops(trip);
  const payload: ShareTrip = {
    v: PAYLOAD_VERSION,
    n: trip.name,
    o: trip.origin
      ? { n: trip.origin.label, la: round(trip.origin.lat), lo: round(trip.origin.lon) }
      : undefined,
    s: ordered.map((stop, index) => {
      const day = stopDay(stop);
      const seq = stopSeq(stop, index);
      return {
        k: stop.place.key,
        n: stop.place.name,
        c: stop.place.country,
        la: round(stop.place.lat),
        lo: round(stop.place.lon),
        ...(stop.place.elevation !== undefined ? { e: Math.round(stop.place.elevation) } : {}),
        ...(stop.place.countryCode ? { cc: stop.place.countryCode } : {}),
        ...(day !== 1 ? { d: day } : {}),
        ...(seq !== index ? { q: seq } : {}),
      };
    }),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeSharedTrip(param: string): SharedTripData | null {
  try {
    const data = JSON.parse(fromBase64Url(param)) as ShareTrip;
    if (data.v !== 1 && data.v !== PAYLOAD_VERSION) return null;
    if (!Array.isArray(data.s)) return null;

    const stops: TripStop[] = data.s
      .filter((p) => typeof p.n === 'string' && Number.isFinite(p.la) && Number.isFinite(p.lo))
      .map((p, index) => {
        const key = typeof p.k === 'string' && p.k ? p.k : `s${p.la}_${p.lo}`;
        
        const day = typeof p.d === 'number' && p.d >= 1 ? Math.floor(p.d) : 1;
        const seq = typeof p.q === 'number' && Number.isFinite(p.q) ? Math.floor(p.q) : index;
        return {
          placeKey: key,
          day,
          seq,
          place: {
            key,
            kind: 'pin',
            name: p.n,
            country: typeof p.c === 'string' ? p.c : '',
            lat: p.la,
            lon: p.lo,
            population: 0,
            ...(typeof p.e === 'number' ? { elevation: p.e } : {}),
            ...(typeof p.cc === 'string' && p.cc ? { countryCode: p.cc } : {}),
          },
        };
      });
    if (stops.length === 0) return null;

    const origin: Origin | undefined =
      data.o && Number.isFinite(data.o.la) && Number.isFinite(data.o.lo)
        ? { label: typeof data.o.n === 'string' && data.o.n ? data.o.n : 'Start', lat: data.o.la, lon: data.o.lo }
        : undefined;

    return {
      name: typeof data.n === 'string' && data.n.trim() ? data.n : 'Shared trip',
      origin,
      stops,
    };
  } catch {
    return null;
  }
}
