import { describe, expect, it } from 'vitest';
import { haversineKm } from '../geo';
import type { LatLon } from '../types';
import { tripProgress } from './progress';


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
    expect(p.projected.lon).toBeCloseTo(2, 6);
    expect(p.alongLegKm).toBeCloseTo(p.legKm, 5);
    
    
    
    
    expect(p.distanceToNextKm).toBeCloseTo(0, 6);
    expect(p.directDistanceToNextKm).toBeGreaterThan(100);
  });

  it('reports the direct distance to the next vertex independently of the projection', () => {
    
    
    const p = tripProgress({ lat: 0.5, lon: 1 }, EAST_LEG)!;
    expect(p.distanceToNextKm).toBeCloseTo(p.legKm / 2, 5);
    expect(p.directDistanceToNextKm).toBeGreaterThan(p.distanceToNextKm);
    expect(p.directDistanceToNextKm).toBeCloseTo(haversineKm({ lat: 0.5, lon: 1 }, EAST_LEG[1]), 6);
  });

  describe('minLegIndex', () => {
    
    
    const LOOP: LatLon[] = [
      { lat: 0, lon: 0 }, // Home (anchor)
      { lat: 0, lon: 1 }, // A
      { lat: 1, lon: 1 }, // B
      { lat: 0, lon: 0 }, // Home again
    ];

    it('snaps a driver still parked at home onto the closing leg of a loop', () => {
      
      
      const p = tripProgress({ lat: 0.0003, lon: 0.0003 }, LOOP)!;
      expect(p.legIndex).toBe(2);
      expect(p.nextVertexIndex).toBe(3);
      expect(p.directDistanceToNextKm).toBeLessThan(0.1); // reads as "arrived home"
    });

    it('cannot save the loop start on its own - that is the run cursor guard job', () => {
      
      
      const p = tripProgress({ lat: 0.0003, lon: 0.0003 }, LOOP, 0)!;
      expect(p.legIndex).toBe(2);
    });

    it('never picks a leg before minLegIndex, even when a nearer one exists', () => {
      
      const atStopA: LatLon = { lat: 0, lon: 1 };
      expect(tripProgress(atStopA, LOOP)!.legIndex).toBe(0); // unconstrained: perfect fit on leg 0

      const p = tripProgress(atStopA, LOOP, 2)!;
      expect(p.legIndex).toBe(2);
      expect(p.nextVertexIndex).toBe(3);
      expect(p.offRouteKm).toBeGreaterThan(1); // honest: we are well off the closing leg
    });

    it('clamps an out-of-range minLegIndex into the available leg range', () => {
      expect(tripProgress({ lat: 0, lon: 0.5 }, LOOP, 99)!.legIndex).toBe(2);
      expect(tripProgress({ lat: 0, lon: 0.5 }, LOOP, -5)!.legIndex).toBe(0);
    });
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
    
    expect(p.offRouteKm).toBeGreaterThan(100);
    expect(p.offRouteKm).toBeLessThan(120);
  });
});
