import { describe, expect, it } from 'vitest';
import { fitTrip } from './tripFit';

const CADIZ = { lat: 36.53, lon: -6.29 };
const MALAGA = { lat: 36.72, lon: -4.42 };
const BILBAO = { lat: 43.26, lon: -2.93 };
const NONE = { top: 0, bottom: 0, left: 0, right: 0 };
const VIEW = { width: 800, height: 600 };

describe('fitTrip', () => {
  it('has nothing to frame without coordinates', () => {
    expect(fitTrip([], VIEW, NONE)).toBeNull();
  });

  it('fits the wider axis exactly', () => {
    const fit = fitTrip([CADIZ, MALAGA], VIEW, NONE)!;
    const spanPx = ((MALAGA.lon - CADIZ.lon) / 360) * 512 * 2 ** fit.zoom;
    expect(spanPx).toBeCloseTo(VIEW.width, 5);
  });

  it('zooms out when a sheet covers part of the map', () => {
    const open = fitTrip([CADIZ, BILBAO], VIEW, NONE)!;
    const covered = fitTrip([CADIZ, BILBAO], VIEW, { ...NONE, bottom: 300 })!;
    expect(covered.zoom).toBeCloseTo(open.zoom - 1, 5);
    expect(covered.center).toEqual(open.center);
  });

  it('caps the zoom for a single stop and centres on it', () => {
    const fit = fitTrip([CADIZ], VIEW, NONE)!;
    expect(fit.zoom).toBe(10);
    expect(fit.center[0]).toBeCloseTo(CADIZ.lon, 6);
    expect(fit.center[1]).toBeCloseTo(CADIZ.lat, 6);
  });

  it('stays finite when the padding is larger than the viewport', () => {
    const fit = fitTrip([CADIZ, BILBAO], { width: 200, height: 200 }, { ...NONE, left: 460, bottom: 400 })!;
    expect(Number.isFinite(fit.zoom)).toBe(true);
    expect(fit.zoom).toBeGreaterThanOrEqual(0);
  });
});
