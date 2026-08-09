import { describe, expect, it } from 'vitest';
import { solarPosition, sunGlareAhead } from './solarPosition';

const LONDON = { lat: 51.5, lon: -0.1 };

function expectNear(actual: number, expected: number, tol: number): void {
  expect(actual).toBeGreaterThanOrEqual(expected - tol);
  expect(actual).toBeLessThanOrEqual(expected + tol);
}

describe('solarPosition', () => {
  it('puts the sun nearly overhead at the equator on the equinox at solar noon', () => {
    const { elevationDeg } = solarPosition({ lat: 0, lon: 0 }, new Date('2026-03-20T12:00:00Z'));
    expect(elevationDeg).toBeGreaterThan(60);
    expect(elevationDeg).toBeLessThanOrEqual(90);
  });

  it('gives a high southern sun at London solar noon in midsummer', () => {
    const { azimuthDeg, elevationDeg } = solarPosition(LONDON, new Date('2026-06-21T12:00:00Z'));
    expect(elevationDeg).toBeGreaterThan(40);
    expectNear(elevationDeg, 61.95, 3);
    expect(azimuthDeg).toBeGreaterThan(135);
    expect(azimuthDeg).toBeLessThan(225);
    expectNear(azimuthDeg, 179.2, 5);
  });

  it('puts the sun below the horizon at London around local midnight', () => {
    const { elevationDeg } = solarPosition(LONDON, new Date('2026-06-21T00:00:00Z'));
    expect(elevationDeg).toBeLessThan(0);
    expectNear(elevationDeg, -15.05, 3);
  });

  it('places the morning sun in the eastern half of the sky', () => {
    const { azimuthDeg, elevationDeg } = solarPosition(LONDON, new Date('2026-06-21T06:00:00Z'));
    expect(elevationDeg).toBeGreaterThan(0);
    expect(azimuthDeg).toBeGreaterThan(0);
    expect(azimuthDeg).toBeLessThan(180);
    expectNear(azimuthDeg, 74.6, 5);
  });

  it('places the afternoon sun in the western half of the sky', () => {
    const { azimuthDeg, elevationDeg } = solarPosition(LONDON, new Date('2026-06-21T16:00:00Z'));
    expect(elevationDeg).toBeGreaterThan(0);
    expect(azimuthDeg).toBeGreaterThan(180);
    expect(azimuthDeg).toBeLessThan(360);
    expectNear(azimuthDeg, 261.7, 5);
  });
});

describe('sunGlareAhead', () => {
  const LOW_SUN = new Date('2026-06-21T04:30:00Z');
  const LOW_SUN_AZIMUTH = 58;

  it('flags a low sun sitting close to the heading', () => {
    expect(sunGlareAhead(LONDON, LOW_SUN_AZIMUTH, LOW_SUN)).toBe(true);
  });

  it('does not flag a low sun 180° behind the heading', () => {
    expect(sunGlareAhead(LONDON, LOW_SUN_AZIMUTH + 180, LOW_SUN)).toBe(false);
  });

  it('does not flag a sun that is high overhead even when dead ahead', () => {
    const noon = new Date('2026-03-20T12:00:00Z');
    const { azimuthDeg } = solarPosition({ lat: 0, lon: 0 }, noon);
    expect(sunGlareAhead({ lat: 0, lon: 0 }, azimuthDeg, noon)).toBe(false);
  });

  it('does not flag a sun below the horizon', () => {
    expect(sunGlareAhead(LONDON, 0, new Date('2026-06-21T00:00:00Z'))).toBe(false);
  });

  it('respects a custom cone width', () => {
    expect(sunGlareAhead(LONDON, LOW_SUN_AZIMUTH + 30, LOW_SUN)).toBe(false);
    expect(sunGlareAhead(LONDON, LOW_SUN_AZIMUTH + 30, LOW_SUN, { coneDeg: 40 })).toBe(true);
  });
});
