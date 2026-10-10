import { describe, expect, it } from 'vitest';
import { bearingBetween, circleRing, destinationPoint, haversineKm, snapToGrid } from './geo';

const VILNIUS = { lat: 54.687, lon: 25.28 };
const KAUNAS = { lat: 54.897, lon: 23.89 };

describe('haversineKm', () => {
  it('returns 0 for identical points', () => {
    expect(haversineKm(VILNIUS, VILNIUS)).toBe(0);
  });

  it('matches the known Vilnius-Kaunas distance (~92 km)', () => {
    const distance = haversineKm(VILNIUS, KAUNAS);
    expect(distance).toBeGreaterThan(88);
    expect(distance).toBeLessThan(96);
  });

  it('is symmetric', () => {
    expect(haversineKm(VILNIUS, KAUNAS)).toBeCloseTo(haversineKm(KAUNAS, VILNIUS), 10);
  });
});

describe('snapToGrid', () => {
  it('snaps to the default 0.05° grid', () => {
    expect(snapToGrid(54.687)).toBeCloseTo(54.7, 10);
    expect(snapToGrid(25.28)).toBeCloseTo(25.3, 10);
  });

  it('keeps nearby coordinates on the same cell', () => {
    expect(snapToGrid(54.6871)).toBe(snapToGrid(54.6899));
  });
});

describe('circleRing', () => {
  it('produces a closed ring with steps+1 points', () => {
    const ring = circleRing(VILNIUS, 100, 32);
    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring[32]);
  });

  it('keeps every point at the requested radius', () => {
    const ring = circleRing(VILNIUS, 300, 16);
    for (const [lon, lat] of ring) {
      expect(haversineKm(VILNIUS, { lat, lon })).toBeCloseTo(300, 0);
    }
  });
});

describe('bearingBetween', () => {
  const ORIGIN = { lat: 0, lon: 0 };

  it('reads 0 due north, 90 due east, 180 due south, 270 due west', () => {
    expect(bearingBetween(ORIGIN, { lat: 1, lon: 0 })).toBeCloseTo(0, 5);
    expect(bearingBetween(ORIGIN, { lat: 0, lon: 1 })).toBeCloseTo(90, 5);
    expect(bearingBetween(ORIGIN, { lat: -1, lon: 0 })).toBeCloseTo(180, 5);
    expect(bearingBetween(ORIGIN, { lat: 0, lon: -1 })).toBeCloseTo(270, 5);
  });

  it('normalises continuously into [0, 360) instead of returning negatives', () => {
    const northwest = bearingBetween(ORIGIN, { lat: 1, lon: -1 });
    expect(northwest).toBeGreaterThanOrEqual(0);
    expect(northwest).toBeLessThan(360);
    expect(northwest).toBeCloseTo(315, 0);
  });
});

describe('destinationPoint', () => {
  it('round-trips the travelled distance via haversineKm (within 0.5%)', () => {
    const dest = destinationPoint(VILNIUS, 42, 120);
    const measured = haversineKm(VILNIUS, dest);
    expect(Math.abs(measured - 120) / 120).toBeLessThan(0.005);
  });

  it('moving 111 km due north raises latitude by ~1° and keeps longitude', () => {
    const north = destinationPoint(VILNIUS, 0, 111);
    expect(north.lat - VILNIUS.lat).toBeCloseTo(1, 1);
    expect(north.lon).toBeCloseTo(VILNIUS.lon, 5);
  });

  it('there-and-back (bearing b then b+180) returns near the origin', () => {
    const out = destinationPoint(VILNIUS, 73, 50);
    const back = destinationPoint(out, 73 + 180, 50);
    expect(haversineKm(VILNIUS, back)).toBeLessThan(2);
  });

  it('normalises longitude into [-180, 180) across the antimeridian', () => {
    const dest = destinationPoint({ lat: 0, lon: 179 }, 90, 300);
    expect(dest.lon).toBeGreaterThanOrEqual(-180);
    expect(dest.lon).toBeLessThan(180);
    expect(dest.lon).toBeLessThan(0);
  });
});
