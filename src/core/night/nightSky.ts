import type { LatLon } from '../types';
import type { HourPoint } from '../weather/hourly';

export type NightSkyBand = 'great' | 'decent' | 'poor';

export interface ClearWindow {
  from: number;
  to: number;
}

export interface NightSkyOutlook {
  clearWindow?: ClearWindow;
  avgCloudCover: number;
  darkHours: number;
  moonPhase: number;
  moonIllumination: number;
  band: NightSkyBand;
}

const MS_PER_DAY = 86_400_000;
const UNIX_EPOCH_JD = 2_440_587.5;
const SYNODIC_MONTH_DAYS = 29.530588853;
const NEW_MOON_EPOCH_JD = 2_451_550.1;

const CLEAR_CLOUD_MAX = 25;
const MIN_WINDOW_HOURS = 2;
const GREAT_WINDOW_HOURS = 4;
const NEW_MOON_ILLUMINATION_MAX = 0.15;
const FULL_MOON_ILLUMINATION_MIN = 0.85;

export function moonPhaseAt(time: Date): { phase: number; illumination: number } {
  const julianDate = time.getTime() / MS_PER_DAY + UNIX_EPOCH_JD;
  const lunations = (julianDate - NEW_MOON_EPOCH_JD) / SYNODIC_MONTH_DAYS;
  const phase = lunations - Math.floor(lunations);
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  return { phase, illumination };
}

export function moonPhaseLabel(phase: number): string {
  if (phase < 0.033 || phase >= 0.967) return 'new moon';
  if (phase < 0.217) return 'waxing crescent';
  if (phase < 0.283) return 'first quarter';
  if (phase < 0.467) return 'waxing gibbous';
  if (phase < 0.533) return 'full moon';
  if (phase < 0.717) return 'waning gibbous';
  if (phase < 0.783) return 'last quarter';
  return 'waning crescent';
}

function nextDateIso(date: string): string {
  const next = new Date(new Date(`${date}T00:00:00Z`).getTime() + MS_PER_DAY);
  return next.toISOString().slice(0, 10);
}

function twilightTrim(lat: number): number {
  const absLat = Math.abs(lat);
  if (absLat < 40) return 1;
  if (absLat < 58) return 2;
  return 3;
}

interface TonightHours {
  evening: HourPoint[];
  morning: HourPoint[];
}

function tonightHours(hourly: HourPoint[], date: string): TonightHours {
  const next = nextDateIso(date);
  const byHour = (a: HourPoint, b: HourPoint) => a.hour - b.hour;
  return {
    evening: hourly.filter((p) => p.date === date && !p.isDay && p.hour >= 12).sort(byHour),
    morning: hourly.filter((p) => p.date === next && !p.isDay && p.hour < 12).sort(byHour),
  };
}

function longestClearRun(points: HourPoint[]): HourPoint[] {
  let best: HourPoint[] = [];
  let run: HourPoint[] = [];
  for (const point of points) {
    if (point.cloud > CLEAR_CLOUD_MAX) {
      run = [];
      continue;
    }
    const prev = run[run.length - 1];
    const isConsecutive = prev !== undefined && point.hour === (prev.hour + 1) % 24;
    run = run.length === 0 || isConsecutive ? [...run, point] : [point];
    if (run.length > best.length) best = run;
  }
  return best;
}

function bandFor(windowHours: number, illumination: number): NightSkyBand {
  if (windowHours < MIN_WINDOW_HOURS) return 'poor';
  const base: NightSkyBand = windowHours >= GREAT_WINDOW_HOURS ? 'great' : 'decent';
  if (illumination <= NEW_MOON_ILLUMINATION_MAX) return 'great';
  if (illumination >= FULL_MOON_ILLUMINATION_MIN) return 'decent';
  return base;
}

export function nightSkyOutlook(hourly: HourPoint[], date: string, coords: LatLon): NightSkyOutlook {
  const { evening, morning } = tonightHours(hourly, date);
  const trim = twilightTrim(coords.lat);
  const night = [...evening, ...morning];
  const darkEnd = morning.length > 0 ? night.length - trim : night.length;
  const dark = trim < darkEnd ? night.slice(trim, darkEnd) : [];

  const midnight = new Date(`${nextDateIso(date)}T00:00:00Z`);
  const { phase: moonPhase, illumination: moonIllumination } = moonPhaseAt(midnight);

  const avgCloudCover =
    dark.length === 0 ? 0 : Math.round(dark.reduce((sum, p) => sum + p.cloud, 0) / dark.length);

  const run = longestClearRun(dark);
  const clearWindow: ClearWindow | undefined =
    run.length >= MIN_WINDOW_HOURS
      ? { from: run[0].hour, to: (run[run.length - 1].hour + 1) % 24 }
      : undefined;

  return {
    clearWindow,
    avgCloudCover,
    darkHours: dark.length,
    moonPhase,
    moonIllumination,
    band: bandFor(run.length, moonIllumination),
  };
}
