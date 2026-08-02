import { haversineKm } from '../geo';
import type { LatLon } from '../types';
import type { TripStop } from './trip';

/**
 * Ephemeral state for one drive through a trip. Session-only: never persisted,
 * so it can be rebuilt from scratch on reload without touching saved data.
 *
 * Geometry alone cannot decide arrival. Projecting the live position onto the
 * planned polyline reports "0 km to the next vertex" whenever the projection
 * clamps to a segment end, which happens constantly on a loop (the last stop is
 * home, where the driver is standing) and on any retrace. This machine decides
 * from a cursor that moves only on an explicit, latched event instead.
 *
 * Chain note for callers: the In-Trip chain is `[originAnchor, ...orderedStops]`,
 * so the leg leading to ordered stop N is leg N - pass `run.cursor` straight
 * through as `tripProgress`'s `minLegIndex`, and take the next stop from the
 * cursor rather than from `progress.nextVertexIndex`.
 */
export interface TripRun {
  /** Index into the ordered stop list currently being driven toward. */
  cursor: number;
  /** placeKey -> ISO arrival timestamp. Write-once; never re-evaluated. */
  arrivals: Record<string, string>;
  /** Has the driver been seen clear of the cursor stop since the cursor moved. */
  departed: boolean;
  /**
   * Consecutive qualifying fixes at the cursor stop. Lives on the run because a
   * pure reducer has no other memory of the previous fix.
   */
  nearFixes: number;
}

/** One GPS sample, as much of it as arrival needs. */
export interface RunFix {
  coord: LatLon;
  /** Reported horizontal accuracy in metres; null when the device omits it. */
  accuracyM: number | null;
}

/**
 * Inside this true distance of a stop, the driver counts as there; outside it,
 * as departed. Deliberately one threshold and not a hysteresis pair: a second,
 * wider departure radius opens a band where the driver is neither "at" the stop
 * nor "departed" from it, and an arrival in that band can never latch. Chatter
 * is held off by the confirm count and the write-once latch instead.
 */
export const ARRIVAL_RADIUS_KM = 1.5;
/** Fixes that must qualify back to back before an arrival latches. */
export const ARRIVAL_CONFIRM_FIXES = 2;

/** The stop the run is driving toward, or null once every stop is behind it. */
export function currentStop(run: TripRun, stops: readonly TripStop[]): TripStop | null {
  return stops[run.cursor] ?? null;
}

export function hasArrived(run: TripRun, placeKey: string): boolean {
  return typeof run.arrivals[placeKey] === 'string';
}

/**
 * The trip is done when the final stop's arrival is latched. Latches are
 * write-once, so this can only go false -> true: no chatter as GPS drifts.
 */
export function isTripComplete(run: TripRun, stops: readonly TripStop[]): boolean {
  const last = stops[stops.length - 1];
  return last !== undefined && hasArrived(run, last.placeKey);
}

/**
 * Start a run, skipping any leading stops the driver is already standing in.
 * Without this, a trip that opens with the café down the road waits for an
 * arrival that already happened and the cursor never leaves stop 0. The scan is
 * a prefix only - a later stop that happens to be underfoot (home at the end of
 * a loop) must still be driven to.
 */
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
  // The scan exits at the first stop outside the radius, so landing on one here
  // means the driver is already clear of it - no need to spend a fix proving it.
  // Callers should start the run from the first real fix; with `live` null the
  // guard stays closed until the driver is seen leaving the cursor stop.
  const departed = live !== null && stops[cursor] !== undefined;
  return { cursor, arrivals, departed, nearFixes: 0 };
}

/**
 * Fold one GPS fix into the run. Returns the same object when nothing changed so
 * callers can compare by reference.
 */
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

  // Already latched (the cursor was moved back onto a visited stop). The record
  // stands; only a manual transition moves on from here.
  if (hasArrived(run, stop.placeKey)) return run;

  // A 3 km accuracy circle can report "within 1.5 km" from anywhere inside it.
  // Unknown accuracy is allowed through - otherwise a device that omits the
  // field could never finish a trip.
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

/**
 * Manual "not going there" / "next stop". A purely monotonic model traps the
 * driver on a closed road or an abandoned stop, so the override is part of the
 * machine rather than a UI workaround. No arrival is latched: a skipped stop was
 * never visited.
 *
 * `departed` deliberately survives a manual move. Re-arming it would trap a
 * driver who skips to a stop they are already beside - the guard would wait for
 * a departure that is never coming. Only an automatic arrival re-arms it, which
 * is the case the guard actually exists for.
 */
export function skipToNext(run: TripRun): TripRun {
  return { ...run, cursor: run.cursor + 1, nearFixes: 0 };
}

/** Manual step back one stop. Latched arrivals are left alone - they are facts. */
export function goBack(run: TripRun): TripRun {
  if (run.cursor <= 0) return run;
  return { ...run, cursor: run.cursor - 1, nearFixes: 0 };
}
