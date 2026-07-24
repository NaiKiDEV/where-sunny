import { describe, expect, it } from 'vitest';
import type { LatLon } from '../types';
import { tripProgress } from './progress';

// A two-vertex leg running due east along the equator; 1° lon ≈ 111.19 km here.
const EAST_LEG: LatLon[] = [
  { lat: 0, lon: 0 },
  { lat: 0, lon: 2 },
];

describe('tripProgress', () => {
  it('returns null for chains of fewer than 2 points', () => {
    expect(tripProgress({ lat: 0, lon: 0 }, [])).toBeNull();
    expect(tripProgress({ lat: 0, lon: 0 }, [{ lat: 0, lon: 0 }])).toBeNull();
  });

  it('projects a mid-segment point to t≈0.5 with a small off-route distance', () => {
    const p = tripProgress({ lat: 0.001, lon: 1 }, EAST_LEG)!;
    expect(p.legIndex).toBe(0);
    expect(p.projected.lon).toBeCloseTo(1, 5);
    expect(p.alongLegKm).toBeCloseTo(p.legKm / 2, 5);
    expect(p.distanceToNextKm).toBeCloseTo(p.legKm / 2, 5);
    expect(p.offRouteKm).toBeLessThan(1);
    expect(p.bearingToNextDeg).toBeCloseTo(90, 1);
  });

  it('lands exactly on an interior vertex with ~0 off-route distance', () => {
    const chain: LatLon[] = [
      { lat: 0, lon: 0 },
      { lat: 0, lon: 1 },
      { lat: 0, lon: 2 },
    ];
    const p = tripProgress({ lat: 0, lon: 1 }, chain)!;
    expect(p.projected.lon).toBeCloseTo(1, 10);
    expect(p.projected.lat).toBeCloseTo(0, 10);
    expect(p.offRouteKm).toBeCloseTo(0, 6);
  });

  it('clamps a point before the first vertex to legIndex 0, t=0', () => {
    const p = tripProgress({ lat: 0, lon: -1 }, EAST_LEG)!;
    expect(p.legIndex).toBe(0);
    expect(p.alongLegKm).toBeCloseTo(0, 6);
    expect(p.projected.lon).toBeCloseTo(0, 6);
    expect(p.distanceToNextKm).toBeCloseTo(p.legKm, 5);
  });

  it('clamps a point past the last vertex to the last segment, t=1', () => {
    const p = tripProgress({ lat: 0, lon: 3 }, EAST_LEG)!;
    expect(p.legIndex).toBe(0);
    expect(p.distanceToNextKm).toBeCloseTo(0, 6);
    expect(p.projected.lon).toBeCloseTo(2, 6);
    expect(p.alongLegKm).toBeCloseTo(p.legKm, 5);
  });

  it('selects the nearest-perpendicular of three segments (leg 1 wins over leg 0)', () => {
    const chain: LatLon[] = [
      { lat: 0, lon: 0 }, // leg 0: east
      { lat: 0, lon: 1 }, // leg 1: north
      { lat: 1, lon: 1 }, // leg 2: east
      { lat: 1, lon: 2 },
    ];
    const p = tripProgress({ lat: 0.5, lon: 1.05 }, chain)!;
    expect(p.legIndex).toBe(1);
    expect(p.nextVertexIndex).toBe(2);
    expect(p.projected.lat).toBeCloseTo(0.5, 5);
    expect(p.bearingToNextDeg).toBeCloseTo(0, 1); // heading north toward vertex 2
  });

  it('reports a plausible off-route distance for a point beside the route', () => {
    const p = tripProgress({ lat: 1, lon: 1 }, EAST_LEG)!;
    // ~1° north of the equator leg ≈ 111 km away.
    expect(p.offRouteKm).toBeGreaterThan(100);
    expect(p.offRouteKm).toBeLessThan(120);
  });
});
