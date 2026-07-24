/**
 * Temperature trend along the road ahead: compares the nearest and farthest
 * look-ahead samples to answer "is it getting colder / warmer up there, and to
 * what". Pure - the hook feeds it per-sample temperatures.
 */

/** Minimum near->far change (degC) worth mentioning; below it the road is "the same". */
const DEFAULT_THRESHOLD_C = 3;

export interface TempTrend {
  direction: 'cooling' | 'warming';
  /** Temperature (degC) at the farthest sample - where the trend is heading. */
  toTempC: number;
  /** Distance (km) of that farthest sample. */
  distanceKm: number;
}

interface TempPoint {
  distanceKm: number;
  tempC: number | null;
}

/**
 * The trend from the nearest to the farthest sample with a temperature. Returns
 * null when fewer than two samples have data or the change is under the
 * threshold (silence rather than noise about a degree of drift).
 */
export function temperatureTrend(points: TempPoint[], thresholdC = DEFAULT_THRESHOLD_C): TempTrend | null {
  const valid = points
    .filter((p): p is { distanceKm: number; tempC: number } => typeof p.tempC === 'number')
    .sort((a, b) => a.distanceKm - b.distanceKm);
  if (valid.length < 2) return null;

  const near = valid[0];
  const far = valid[valid.length - 1];
  const delta = far.tempC - near.tempC;
  if (Math.abs(delta) < thresholdC) return null;

  return {
    direction: delta < 0 ? 'cooling' : 'warming',
    toTempC: far.tempC,
    distanceKm: far.distanceKm,
  };
}
