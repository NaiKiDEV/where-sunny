import { haversineKm } from '../geo';
import type { LatLon } from '../types';
import { tripProgress, type TripProgress } from './progress';
import { currentStop, isTripComplete, type TripRun } from './run';
import type { TripStop } from './trip';

export const OFF_ROUTE_KM = 10;

export interface TripHudInput {
  run: TripRun | null;
  stops: readonly TripStop[];
  chain: LatLon[];
  live: LatLon | null;
}

export interface TripHud {
  cursor: number;
  stopCount: number;
  stopNumber: number;
  nextStop: TripStop | null;
  finalStopName: string | null;
  afterNextName: string | null;
  noStopsLeft: boolean;
  tripComplete: boolean;
  distanceToNextKm: number | null;
  remainingKm: number | null;
  legFraction: number | null;
  offRoute: boolean;
  progress: TripProgress | null;
}

function distanceToCursorStopKm(
  live: LatLon | null,
  cursorStop: TripStop | null,
  progress: TripProgress | null,
  cursor: number,
): number | null {
  if (live === null || cursorStop === null) return null;
  if (progress !== null && progress.nextVertexIndex - 1 === cursor) {
    return progress.directDistanceToNextKm;
  }
  return haversineKm(live, cursorStop.place);
}

function remainingChainKm(
  distanceToNextKm: number | null,
  chain: LatLon[],
  cursor: number,
): number | null {
  if (distanceToNextKm === null) return null;
  let km = distanceToNextKm;
  for (let i = cursor + 1; i < chain.length - 1; i++) {
    km += haversineKm(chain[i], chain[i + 1]);
  }
  return km;
}

export function deriveTripHud({ run, stops, chain, live }: TripHudInput): TripHud {
  const cursor = run?.cursor ?? 0;
  const stopCount = stops.length;
  const progress = live !== null ? tripProgress(live, chain, cursor) : null;

  const nextStop = run !== null ? currentStop(run, stops) : (stops[0] ?? null);
  const distanceToNextKm = distanceToCursorStopKm(live, nextStop, progress, cursor);

  return {
    cursor,
    stopCount,
    stopNumber: Math.min(cursor + 1, Math.max(stopCount, 1)),
    nextStop,
    finalStopName: stops[stopCount - 1]?.place.name ?? null,
    afterNextName: stops[cursor + 1]?.place.name ?? null,
    noStopsLeft: run !== null && stopCount > 0 && nextStop === null,
    tripComplete: run !== null && isTripComplete(run, stops),
    distanceToNextKm,
    remainingKm: remainingChainKm(distanceToNextKm, chain, cursor),
    legFraction:
      progress !== null && progress.legKm > 0
        ? Math.min(1, progress.alongLegKm / progress.legKm)
        : null,
    offRoute: progress !== null && progress.offRouteKm > OFF_ROUTE_KM,
    progress,
  };
}
