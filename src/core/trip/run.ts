import { haversineKm } from '../geo';
import type { LatLon } from '../types';
import type { TripStop } from './trip';


export interface TripRun {
  
  cursor: number;
  
  arrivals: Record<string, string>;
  
  departed: boolean;
  
  nearFixes: number;
}


export interface RunFix {
  coord: LatLon;
  
  accuracyM: number | null;
}


export const ARRIVAL_RADIUS_KM = 1.5;

export const ARRIVAL_CONFIRM_FIXES = 2;


export function currentStop(run: TripRun, stops: readonly TripStop[]): TripStop | null {
  return stops[run.cursor] ?? null;
}

export function hasArrived(run: TripRun, placeKey: string): boolean {
  return typeof run.arrivals[placeKey] === 'string';
}


export function isTripComplete(run: TripRun, stops: readonly TripStop[]): boolean {
  const last = stops[stops.length - 1];
  return last !== undefined && hasArrived(run, last.placeKey);
}


export function startRun(
  stops: readonly TripStop[],
  live: LatLon | null,
  nowIso: string = new Date().toISOString(),
): TripRun {
  const arrivals: Record<string, string> = {};
  let cursor = 0;
  while (
    live !== null &&
    cursor < stops.length &&
    haversineKm(live, stops[cursor].place) <= ARRIVAL_RADIUS_KM
  ) {
    arrivals[stops[cursor].placeKey] = nowIso;
    cursor += 1;
  }
  
  
  
  
  const departed = live !== null && stops[cursor] !== undefined;
  return { cursor, arrivals, departed, nearFixes: 0 };
}


export function applyFix(
  run: TripRun,
  stops: readonly TripStop[],
  fix: RunFix,
  nowIso: string = new Date().toISOString(),
): TripRun {
  const stop = currentStop(run, stops);
  if (stop === null) return run;

  const distanceKm = haversineKm(fix.coord, stop.place);

  if (!run.departed) {
    return distanceKm > ARRIVAL_RADIUS_KM ? { ...run, departed: true, nearFixes: 0 } : run;
  }

  
  
  if (hasArrived(run, stop.placeKey)) return run;

  
  
  
  const trustworthy = fix.accuracyM === null || fix.accuracyM < ARRIVAL_RADIUS_KM * 1000;
  if (distanceKm > ARRIVAL_RADIUS_KM || !trustworthy) {
    return run.nearFixes === 0 ? run : { ...run, nearFixes: 0 };
  }

  const nearFixes = run.nearFixes + 1;
  if (nearFixes < ARRIVAL_CONFIRM_FIXES) return { ...run, nearFixes };

  return {
    cursor: run.cursor + 1,
    arrivals: { ...run.arrivals, [stop.placeKey]: nowIso },
    departed: false,
    nearFixes: 0,
  };
}


export function skipToNext(run: TripRun): TripRun {
  return { ...run, cursor: run.cursor + 1, nearFixes: 0 };
}


export function goBack(run: TripRun): TripRun {
  if (run.cursor <= 0) return run;
  return { ...run, cursor: run.cursor - 1, nearFixes: 0 };
}
