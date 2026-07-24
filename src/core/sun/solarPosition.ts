import type { LatLon } from '../types';

export interface SolarPosition {
  /** Compass azimuth of the sun, degrees clockwise from true north (0-360). */
  azimuthDeg: number;
  /** Elevation above the horizon, degrees (negative when the sun is below it). */
  elevationDeg: number;
}

const DEG_PER_RAD = 180 / Math.PI;
const RAD_PER_DEG = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
const FULL_CIRCLE_DEG = 360;
const STRAIGHT_ANGLE_DEG = 180;
/** Minutes of solar time swept per degree of longitude / hour angle (24 h / 360°). */
const MINUTES_PER_DEGREE = 4;
/** Scales the equation-of-time polynomial (radians) into minutes. */
const EOT_MINUTES = 229.18;
const DAYS_PER_YEAR = 365;
/** Below this |cos(lat)·sin(zenith)| the azimuth is degenerate (pole / zenith). */
const AZIMUTH_EPSILON = 1e-9;

const DEFAULT_MAX_ELEVATION_DEG = 12;
const DEFAULT_CONE_DEG = 25;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** UTC day of year, 1 on Jan 1. */
function dayOfYearUtc(date: Date): number {
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((date.getTime() - yearStart) / MS_PER_DAY);
}

/**
 * Solar azimuth clockwise from north, via the NOAA branch: `acos` yields the
 * angle off the meridian (0-180), and the afternoon (sun west of the meridian,
 * hour angle > 0) mirrors the morning solution. Falls back to the meridian when
 * the sun is at the zenith or a pole, where azimuth is undefined.
 */
function solarAzimuth(latRad: number, declRad: number, zenithRad: number, hourAngleDeg: number): number {
  const denom = Math.cos(latRad) * Math.sin(zenithRad);
  if (Math.abs(denom) < AZIMUTH_EPSILON) return latRad >= 0 ? STRAIGHT_ANGLE_DEG : 0;
  const ratio = clamp((Math.sin(latRad) * Math.cos(zenithRad) - Math.sin(declRad)) / denom, -1, 1);
  const offMeridianDeg = Math.acos(ratio) * DEG_PER_RAD;
  const azimuth = hourAngleDeg > 0 ? offMeridianDeg + STRAIGHT_ANGLE_DEG : 540 - offMeridianDeg;
  return ((azimuth % FULL_CIRCLE_DEG) + FULL_CIRCLE_DEG) % FULL_CIRCLE_DEG;
}

/** Sun position for a coordinate at an instant, via a standard NOAA-style solar-position algorithm (uses the Date's UTC time). */
export function solarPosition(coord: LatLon, date: Date): SolarPosition {
  const dayOfYear = dayOfYearUtc(date);
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;

  // Fractional year γ (radians): position around the orbit, per NOAA.
  const gamma = ((2 * Math.PI) / DAYS_PER_YEAR) * (dayOfYear - 1 + (utcHours - 12) / 24);

  // Equation of time (minutes) and solar declination (radians): NOAA Fourier series.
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

  // True solar time (minutes) = UTC clock + equation of time + 4 min per degree
  // east; hour angle is degrees from the local meridian (negative = morning).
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

/** Smallest circular gap between two compass bearings, 0-180 degrees. */
function angularGapDeg(a: number, b: number): number {
  const diff = Math.abs(a - b) % FULL_CIRCLE_DEG;
  return diff > STRAIGHT_ANGLE_DEG ? FULL_CIRCLE_DEG - diff : diff;
}

/**
 * Whether the driver is heading roughly into a low sun (glare risk): the sun is
 * above the horizon but low (elevation in (0, maxElevationDeg]) AND the angular
 * gap between the sun's azimuth and `headingDeg` is within `coneDeg`. Returns
 * false when the sun is below the horizon, too high, or off to the side.
 */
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
