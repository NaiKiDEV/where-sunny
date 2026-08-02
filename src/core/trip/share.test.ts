import { describe, expect, it } from 'vitest';
import { addStop, moveStopToDay, orderedStops, stopDay, type Trip } from './trip';
import { decodeSharedTrip, encodeTrip } from './share';
import type { Place } from '../types';

/** Base64url-encode a literal payload, mirroring the codec's own encoder. */
function encodePayload(payload: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function place(key: string, name: string, lat: number, lon: number, elevation?: number): Place {
  return { key, kind: 'city', name, country: 'CH', lat, lon, population: 1000, elevation };
}

function makeTrip(): Trip {
  let t: Trip = {
    id: 't1',
    name: 'Alpine loop',
    origin: { lat: 47.37, lon: 8.54, label: 'Zürich' },
    stops: [],
    createdAt: '2026-07-12T00:00:00Z',
  };
  t = addStop(t, place('c1', 'Davos', 46.8, 9.83, 1560));
  t = addStop(t, place('c2', 'Café Bär', 46.0, 7.75)); // unicode + no elevation
  return t;
}

describe('encodeTrip / decodeSharedTrip', () => {
  it('round-trips name, origin, and stops through a URL-safe string', () => {
    const encoded = encodeTrip(makeTrip());
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/); // URL-safe, no padding

    const decoded = decodeSharedTrip(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.name).toBe('Alpine loop');
    expect(decoded!.origin?.label).toBe('Zürich');
    expect(decoded!.stops.map((s) => s.place.name)).toEqual(['Davos', 'Café Bär']);
    expect(decoded!.stops[0].place.elevation).toBe(1560);
    expect(decoded!.stops[1].place.elevation).toBeUndefined();
    expect(decoded!.stops[0].place.lat).toBeCloseTo(46.8, 3);
    // Backward compatible: stops encoded without `cc` decode with no countryCode.
    expect(decoded!.stops[0].place.countryCode).toBeUndefined();
  });

  it('round-trips countryCode when a stop carries one', () => {
    const withCode: Place = {
      key: 'p1',
      kind: 'pin',
      name: 'Nice',
      country: 'France',
      countryCode: 'FR',
      lat: 43.7,
      lon: 7.26,
      population: 340000,
    };
    let trip: Trip = { id: 't2', name: 'Riviera', stops: [], createdAt: '2026-07-12T00:00:00Z' };
    trip = addStop(trip, withCode);

    const decoded = decodeSharedTrip(encodeTrip(trip));
    expect(decoded).not.toBeNull();
    expect(decoded!.stops[0].place.countryCode).toBe('FR');
    expect(decoded!.stops[0].place.country).toBe('France');
  });

  it('returns null for garbage input', () => {
    expect(decodeSharedTrip('not-valid-base64!!')).toBeNull();
    expect(decodeSharedTrip('')).toBeNull();
  });

  it('rejects a payload with no stops', () => {
    const empty: Trip = { id: 'x', name: 'Empty', stops: [], createdAt: '2026-07-12T00:00:00Z' };
    expect(decodeSharedTrip(encodeTrip(empty))).toBeNull();
  });
});

describe('itinerary round trip (v2)', () => {
  function multiDay(): Trip {
    let t: Trip = { id: 't3', name: 'Five days', stops: [], createdAt: '2026-07-12T00:00:00Z' };
    ['a', 'b', 'c', 'd'].forEach((k, i) => (t = addStop(t, place(k, k.toUpperCase(), i, i))));
    t = moveStopToDay(t, 'c', 2);
    t = moveStopToDay(t, 'd', 2);
    t = moveStopToDay(t, 'b', 3);
    return t;
  }

  it('carries days across so a shared plan is not one day-1 pile', () => {
    const source = multiDay();
    const decoded = decodeSharedTrip(encodeTrip(source))!;

    expect(decoded.stops.map((s) => stopDay(s))).toEqual([1, 2, 2, 3]);
    expect(decoded.stops.map((s) => s.place.name)).toEqual(['A', 'C', 'D', 'B']);
  });

  it('preserves within-day sequence, not just the day', () => {
    let source = multiDay();
    source = { ...source, stops: source.stops.map((s) => ({ ...s })) };
    const shuffled = { ...source, stops: [...source.stops].reverse() };

    const decoded = decodeSharedTrip(encodeTrip(shuffled))!;
    const rebuilt = { ...shuffled, stops: decoded.stops };
    expect(orderedStops(rebuilt).map((s) => s.place.name)).toEqual(
      orderedStops(shuffled).map((s) => s.place.name),
    );
  });

  it('ignores the retired `nt` note key rather than choking on it', () => {
    // v2 links written while stop notes existed are still in the wild. Nothing
    // ever wrote one from the app, but a hand-crafted URL could, and the trip
    // around it must still arrive intact.
    const withNote = {
      v: 2,
      n: 'Noted',
      s: [{ k: 'n1', n: 'Nice', c: 'FR', la: 43.7, lo: 7.26, nt: 'Book the ferry ticket' }],
    };
    const decoded = decodeSharedTrip(encodePayload(withNote))!;

    expect(decoded).not.toBeNull();
    expect(decoded.stops).toHaveLength(1);
    expect(decoded.stops[0].place.name).toBe('Nice');
    expect(decoded.stops[0]).not.toHaveProperty('note');
  });
});

describe('v1 payloads', () => {
  const V1 = {
    v: 1,
    n: 'Old link',
    o: { n: 'Zürich', la: 47.37, lo: 8.54 },
    s: [
      { k: 'c1', n: 'Davos', c: 'CH', la: 46.8, lo: 9.83, e: 1560 },
      { k: 'c2', n: 'Sion', c: 'CH', la: 46.23, lo: 7.36 },
      { k: 'c3', n: 'Locarno', c: 'CH', la: 46.17, lo: 8.79 },
    ],
  };

  it('still decodes, defaulting day to 1 and seq to the array index', () => {
    const decoded = decodeSharedTrip(encodePayload(V1))!;

    expect(decoded).not.toBeNull();
    expect(decoded.name).toBe('Old link');
    expect(decoded.origin?.label).toBe('Zürich');
    expect(decoded.stops.map((s) => s.place.name)).toEqual(['Davos', 'Sion', 'Locarno']);
    expect(decoded.stops.map((s) => stopDay(s))).toEqual([1, 1, 1]);
    expect(decoded.stops.map((s) => s.seq)).toEqual([0, 1, 2]);
    expect(decoded.stops[0].place.elevation).toBe(1560);
  });

  it('orders a decoded v1 trip exactly as the link was written', () => {
    const decoded = decodeSharedTrip(encodePayload(V1))!;
    const rebuilt: Trip = { id: 'v1', name: decoded.name, stops: decoded.stops, createdAt: '' };
    expect(orderedStops(rebuilt).map((s) => s.place.name)).toEqual(['Davos', 'Sion', 'Locarno']);
  });

  it('indexes seq past entries the decoder drops as invalid', () => {
    const withJunk = { ...V1, s: [V1.s[0], { n: 'Broken', la: 'nope', lo: 1 }, V1.s[1]] };
    const decoded = decodeSharedTrip(encodePayload(withJunk))!;
    expect(decoded.stops.map((s) => s.seq)).toEqual([0, 1]);
  });

  it('rejects an unknown future version rather than guessing', () => {
    expect(decodeSharedTrip(encodePayload({ ...V1, v: 99 }))).toBeNull();
  });
});
