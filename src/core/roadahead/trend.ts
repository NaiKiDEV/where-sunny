
const DEFAULT_THRESHOLD_C = 3;

export interface TempTrend {
  direction: 'cooling' | 'warming';
  toTempC: number;
  distanceKm: number;
}

interface TempPoint {
  distanceKm: number;
  tempC: number | null;
}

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
