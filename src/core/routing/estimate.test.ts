import { describe, expect, it } from 'vitest';
import { haversineKm } from '../geo';
import { ESTIMATED_KMH, ROAD_FACTOR, estimatedDriveKm, estimatedDriveMinutes } from './estimate';

const AMSTERDAM = { lat: 52.3676, lon: 4.9041 };
const BERLIN = { lat: 52.52, lon: 13.405 };
const GENEVA = { lat: 46.2044, lon: 6.1432 };
const MILAN = { lat: 45.4642, lon: 9.19 };
const SPLIT = { lat: 43.5081, lon: 16.4402 };
const UTRECHT = { lat: 52.0907, lon: 5.1214 };
const VIENNA = { lat: 48.2082, lon: 16.3738 };
const ZAGREB = { lat: 45.815, lon: 15.9819 };

/** Road km and drive minutes from the OSRM calibration run recorded in estimate.ts. */
const MEASURED = {
  milanGeneva: { km: 318, minutes: 239 },
  berlinVienna: { km: 678, minutes: 447 },
  zagrebSplit: { km: 410, minutes: 271 },
} as const;

function relativeError(estimate: number, measured: number): number {
  return Math.abs(estimate - measured) / measured;
}

describe('estimatedDriveKm', () => {
  it('returns zero for a point against itself', () => {
    expect(estimatedDriveKm(BERLIN, BERLIN)).toBe(0);
  });

  it('is symmetric', () => {
    expect(estimatedDriveKm(BERLIN, VIENNA)).toBe(estimatedDriveKm(VIENNA, BERLIN));
  });

  it('grows with the straight-line distance', () => {
    const nearby = estimatedDriveKm(AMSTERDAM, UTRECHT);
    const midRange = estimatedDriveKm(MILAN, GENEVA);
    const longHaul = estimatedDriveKm(BERLIN, VIENNA);
    expect(nearby).toBeLessThan(midRange);
    expect(midRange).toBeLessThan(longHaul);
  });

  it('never proposes a road shorter than the great circle', () => {
    const pairs = [
      [BERLIN, BERLIN],
      [AMSTERDAM, UTRECHT],
      [MILAN, GENEVA],
      [ZAGREB, SPLIT],
      [BERLIN, VIENNA],
    ] as const;
    for (const [a, b] of pairs) {
      expect(estimatedDriveKm(a, b)).toBeGreaterThanOrEqual(haversineKm(a, b));
    }
    // The property above holds only while the detour index stays at or above 1.
    expect(ROAD_FACTOR).toBeGreaterThanOrEqual(1);
  });
});

describe('estimatedDriveMinutes', () => {
  it('returns zero for a point against itself', () => {
    expect(estimatedDriveMinutes(BERLIN, BERLIN)).toBe(0);
  });

  it('is symmetric', () => {
    expect(estimatedDriveMinutes(BERLIN, VIENNA)).toBe(estimatedDriveMinutes(VIENNA, BERLIN));
  });

  it('grows with the straight-line distance', () => {
    const nearby = estimatedDriveMinutes(AMSTERDAM, UTRECHT);
    const midRange = estimatedDriveMinutes(MILAN, GENEVA);
    const longHaul = estimatedDriveMinutes(BERLIN, VIENNA);
    expect(nearby).toBeLessThan(midRange);
    expect(midRange).toBeLessThan(longHaul);
  });

  it('converts the estimated distance at ESTIMATED_KMH', () => {
    const hours = estimatedDriveKm(MILAN, GENEVA) / ESTIMATED_KMH;
    expect(estimatedDriveMinutes(MILAN, GENEVA)).toBeCloseTo(hours * 60, 9);
  });
});

/**
 * Guards the two constants against casual edits. Bands come from the measured
 * spread in estimate.ts (drive-minute error -36% to +29%, median +2%), so each
 * pair gets the tolerance its terrain earned rather than one blanket number.
 */
describe('calibration against measured OSRM routes', () => {
  it('lands within 12% on Milan→Geneva, the best-behaved measured pair', () => {
    // Measured error is 2% on both distance and time, so 12% is headroom for OSRM
    // re-routing, not slack: either constant moving ~10% trips this.
    expect(relativeError(estimatedDriveKm(MILAN, GENEVA), MEASURED.milanGeneva.km)).toBeLessThan(
      0.12,
    );
    expect(
      relativeError(estimatedDriveMinutes(MILAN, GENEVA), MEASURED.milanGeneva.minutes),
    ).toBeLessThan(0.12);
  });

  it('lands within 20% on the long motorway leg Berlin→Vienna', () => {
    // Distance is near-exact here; the wider band is for time, where the
    // documented long-motorway over-estimate already spends 14% of it.
    expect(relativeError(estimatedDriveKm(BERLIN, VIENNA), MEASURED.berlinVienna.km)).toBeLessThan(
      0.2,
    );
    expect(
      relativeError(estimatedDriveMinutes(BERLIN, VIENNA), MEASURED.berlinVienna.minutes),
    ).toBeLessThan(0.2);
  });

  it('under-states the indented coast on Zagreb→Split, the known blind spot', () => {
    // Asserted rather than tolerated: a straight line across the Adriatic hinterland
    // misses ~18% of the real road, and downstream copy is written around that.
    expect(estimatedDriveKm(ZAGREB, SPLIT)).toBeLessThan(MEASURED.zagrebSplit.km);
    expect(relativeError(estimatedDriveKm(ZAGREB, SPLIT), MEASURED.zagrebSplit.km)).toBeLessThan(
      0.25,
    );
    expect(
      relativeError(estimatedDriveMinutes(ZAGREB, SPLIT), MEASURED.zagrebSplit.minutes),
    ).toBeLessThan(0.25);
  });
});
