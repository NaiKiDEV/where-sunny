import type { LatLon } from '../types';

export interface SolarPosition {
  azimuthDeg: number;
  elevationDeg: number;
}

const DEG_PER_RAD = 180 / Math.PI;
const RAD_PER_DEG = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
const FULL_CIRCLE_DEG = 360;
const STRAIGHT_ANGLE_DEG = 180;
const MINUTES_PER_DEGREE = 4;
const EOT_MINUTES = 229.18;
const DAYS_PER_YEAR = 365;
const AZIMUTH_EPSILON = 1e-9;

const DEFAULT_MAX_ELEVATION_DEG = 12;
const DEFAULT_CONE_DEG = 25;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function dayOfYearUtc(date: Date): number {
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((date.getTime() - yearStart) / MS_PER_DAY);
}

function solarAzimuth(latRad: number, declRad: number, zenithRad: number, hourAngleDeg: number): number {
  const denom = Math.cos(latRad) * Math.sin(zenithRad);
  if (Math.abs(denom) < AZIMUTH_EPSILON) return latRad >= 0 ? STRAIGHT_ANGLE_DEG : 0;
  const ratio = clamp((Math.sin(latRad) * Math.cos(zenithRad) - Math.sin(declRad)) / denom, -1, 1);
  const offMeridianDeg = Math.acos(ratio) * DEG_PER_RAD;
  const azimuth = hourAngleDeg > 0 ? offMeridianDeg + STRAIGHT_ANGLE_DEG : 540 - offMeridianDeg;
  return ((azimuth % FULL_CIRCLE_DEG) + FULL_CIRCLE_DEG) % FULL_CIRCLE_DEG;
}

export function solarPosition(coord: LatLon, date: Date): SolarPosition {
  const dayOfYear = dayOfYearUtc(date);
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;

  const gamma = ((2 * Math.PI) / DAYS_PER_YEAR) * (dayOfYear - 1 + (utcHours - 12) / 24);

  const eqTime =
    EOT_MINUTES *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const trueSolarTime = utcHours * 60 + eqTime + MINUTES_PER_DEGREE * coord.lon;
  const hourAngleDeg = trueSolarTime / MINUTES_PER_DEGREE - STRAIGHT_ANGLE_DEG;

  const latRad = coord.lat * RAD_PER_DEG;
  const haRad = hourAngleDeg * RAD_PER_DEG;
  const cosZenith =
    Math.sin(latRad) * Math.sin(declRad) + Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad);
  const zenithRad = Math.acos(clamp(cosZenith, -1, 1));

  return {
    azimuthDeg: solarAzimuth(latRad, declRad, zenithRad, hourAngleDeg),
    elevationDeg: 90 - zenithRad * DEG_PER_RAD,
  };
}

function angularGapDeg(a: number, b: number): number {
  const diff = Math.abs(a - b) % FULL_CIRCLE_DEG;
  return diff > STRAIGHT_ANGLE_DEG ? FULL_CIRCLE_DEG - diff : diff;
}

export function sunGlareAhead(
  coord: LatLon,
  headingDeg: number,
  date: Date,
  opts: { maxElevationDeg?: number; coneDeg?: number } = {},
): boolean {
  const { maxElevationDeg = DEFAULT_MAX_ELEVATION_DEG, coneDeg = DEFAULT_CONE_DEG } = opts;
  const { azimuthDeg, elevationDeg } = solarPosition(coord, date);
  if (elevationDeg <= 0 || elevationDeg > maxElevationDeg) return false;
  return angularGapDeg(azimuthDeg, headingDeg) <= coneDeg;
}
