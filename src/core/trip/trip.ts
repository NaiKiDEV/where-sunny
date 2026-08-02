import { haversineKm } from '../geo';
import type { LatLon, Origin, Place } from '../types';

/** One stop on a trip. The place is a denormalized snapshot: bundled-city keys
 * are index-based and would drift across dataset rebuilds, so a saved trip must
 * carry enough to render and forecast itself without the live candidate list. */
export interface TripStop {
  placeKey: string;
  place: Place;
  /** 1-based day this stop is planned for. Several stops can share a day. */
  day?: number;
  /**
   * Position within the day, ascending. Optional so trips saved before ordering
   * existed still load - see stopSeq for why that matters.
   */
  seq?: number;
}

/** A saved itinerary. Stops are grouped into days; order within a day is the
 * visiting sequence. */
export interface Trip {
  id: string;
  name: string;
  /** Departure snapshot, used for the first leg + proximity ordering. */
  origin?: Origin;
  stops: TripStop[];
  createdAt: string;
}

export interface TripLeg {
  from: string;
  to: string;
  km: number;
}

/** A stop's day, defaulting to 1 (covers legacy stops persisted before days). */
export function stopDay(stop: TripStop): number {
  return typeof stop.day === 'number' && stop.day >= 1 ? Math.floor(stop.day) : 1;
}

/** How many days the trip spans (0 when empty). */
export function tripDayCount(trip: Trip): number {
  return trip.stops.length === 0 ? 0 : trip.stops.reduce((max, s) => Math.max(max, stopDay(s)), 1);
}

/**
 * A stop's position within its day, falling back to its index in `trip.stops`.
 *
 * The fallback is load-bearing: every trip already in localStorage predates
 * `seq`, and the index is exactly the order those trips are displayed in today,
 * so they keep rendering identically with no migration. That matters because the
 * Zustand persist config is at version 1 with no `migrate` function - bumping the
 * version would throw during rehydration and let the next write overwrite the
 * user's real trips with defaults. Do not bump it; this fallback is the migration.
 */
export function stopSeq(stop: TripStop, index: number): number {
  return typeof stop.seq === 'number' && Number.isFinite(stop.seq) ? stop.seq : index;
}

/** Sort a bare stop array into visiting order: day, then seq, then array order. */
function inVisitingOrder(stops: TripStop[]): TripStop[] {
  return stops
    .map((stop, index) => ({ stop, index }))
    .sort(
      (a, b) =>
        stopDay(a.stop) - stopDay(b.stop) ||
        stopSeq(a.stop, a.index) - stopSeq(b.stop, b.index) ||
        a.index - b.index,
    )
    .map((entry) => entry.stop);
}

/**
 * Re-stamp `day` and `seq` densely (0..n-1 per day) over a list already in
 * visiting order. Every mutation runs through this, so the seq invariant becomes
 * true on a trip's first edit without any up-front migration pass.
 */
function stampSequence(ordered: TripStop[]): TripStop[] {
  const nextSeq = new Map<number, number>();
  return ordered.map((stop) => {
    const day = stopDay(stop);
    const seq = nextSeq.get(day) ?? 0;
    nextSeq.set(day, seq + 1);
    return { ...stop, day, seq };
  });
}

/** Stops in visiting order: by day, then by within-day sequence. */
export function orderedStops(trip: Trip): TripStop[] {
  return inVisitingOrder(trip.stops);
}

/** Close any gaps in day numbers (e.g. 1,3 -> 1,2) so days stay contiguous. */
function normalizeDays(stops: TripStop[]): TripStop[] {
  const used = [...new Set(stops.map(stopDay))].sort((a, b) => a - b);
  const remap = new Map(used.map((day, i) => [day, i + 1]));
  return stops.map((s) => ({ ...s, day: remap.get(stopDay(s)) ?? 1 }));
}

export function addStop(trip: Trip, place: Place): Trip {
  if (trip.stops.some((s) => s.placeKey === place.key)) return trip;
  // Land new stops on the current last day - adding several in a row groups
  // them onto the same day, which is the common case ("a few towns in a day").
  const day = trip.stops.length === 0 ? 1 : tripDayCount(trip);
  const added = [...trip.stops, { placeKey: place.key, place, day }];
  return { ...trip, stops: stampSequence(inVisitingOrder(added)) };
}

export function removeStop(trip: Trip, placeKey: string): Trip {
  if (!trip.stops.some((s) => s.placeKey === placeKey)) return trip;
  const kept = normalizeDays(inVisitingOrder(trip.stops.filter((s) => s.placeKey !== placeKey)));
  return { ...trip, stops: stampSequence(kept) };
}

/**
 * Swap a stop with its neighbour inside the same day. Returns the trip unchanged
 * at either end of the day, so the UI can disable the control instead of firing
 * a move that does nothing.
 */
export function moveStopWithinDay(trip: Trip, placeKey: string, delta: -1 | 1): Trip {
  const stop = trip.stops.find((s) => s.placeKey === placeKey);
  if (!stop) return trip;

  const day = stopDay(stop);
  const ordered = inVisitingOrder(trip.stops);
  const dayStops = ordered.filter((s) => stopDay(s) === day);
  const from = dayStops.findIndex((s) => s.placeKey === placeKey);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= dayStops.length) return trip;

  const swapped = [...dayStops];
  [swapped[from], swapped[to]] = [swapped[to], swapped[from]];

  let cursor = 0;
  const merged = ordered.map((s) => (stopDay(s) === day ? swapped[cursor++] : s));
  return { ...trip, stops: stampSequence(merged) };
}

/**
 * Move a stop to an absolute day, landing at the end of it. The target is
 * clamped to [1, tripDayCount + 1] - one past the last day opens a new one - and
 * days are re-compacted afterwards so numbers never gap. Absolute beats relative
 * here: the caller can compare the target against the clamp and disable a move
 * that would do nothing, rather than firing a silent no-op.
 */
export function moveStopToDay(trip: Trip, placeKey: string, targetDay: number): Trip {
  if (!trip.stops.some((s) => s.placeKey === placeKey)) return trip;
  const ceiling = tripDayCount(trip) + 1;
  const day = Math.min(Math.max(1, Math.floor(targetDay)), ceiling);
  // MAX_SAFE_INTEGER parks the stop last within the destination day; stampSequence
  // always overwrites seq, so the sentinel can never reach storage.
  const moved = trip.stops.map((s) =>
    s.placeKey === placeKey ? { ...s, day, seq: Number.MAX_SAFE_INTEGER } : s,
  );
  return { ...trip, stops: stampSequence(normalizeDays(inVisitingOrder(moved))) };
}

export function renameTrip(trip: Trip, name: string): Trip {
  const trimmed = name.trim();
  return trimmed && trimmed !== trip.name ? { ...trip, name: trimmed } : trip;
}

/** Consecutive straight-line legs in visiting order, incl. origin -> first stop. */
export function tripLegs(trip: Trip): TripLeg[] {
  const points: { label: string; coord: LatLon }[] = [];
  if (trip.origin) points.push({ label: trip.origin.label, coord: trip.origin });
  for (const stop of orderedStops(trip)) points.push({ label: stop.place.name, coord: stop.place });

  const legs: TripLeg[] = [];
  for (let i = 1; i < points.length; i++) {
    legs.push({ from: points[i - 1].label, to: points[i].label, km: haversineKm(points[i - 1].coord, points[i].coord) });
  }
  return legs;
}

export function tripTotalKm(trip: Trip): number {
  return tripLegs(trip).reduce((sum, leg) => sum + leg.km, 0);
}

/**
 * Greedy nearest-neighbour reordering within each day, chaining the cursor from
 * the origin through the days. Straight-line only - a genuinely shorter tour
 * would need real routing, which stays out of scope (no free keyless routing).
 *
 * `include` marks the stops the user can actually see. Stops it rejects (banned
 * countries, say) are kept but parked at the end of their day and never used as
 * a cursor, so "Optimize order" cannot route the visible itinerary through a
 * stop the list is hiding. Default: everything participates.
 */
export function orderByProximity(trip: Trip, include: (stop: TripStop) => boolean = () => true): Trip {
  if (trip.stops.length < 3) return trip;
  const ordered = inVisitingOrder(trip.stops);
  let cursor: LatLon = trip.origin ?? ordered[0].place;
  const result: TripStop[] = [];

  for (let day = 1; day <= tripDayCount(trip); day++) {
    const dayStops = ordered.filter((s) => stopDay(s) === day);
    const remaining = dayStops.filter(include);
    while (remaining.length > 0) {
      let bestIndex = 0;
      let bestKm = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const km = haversineKm(cursor, remaining[i].place);
        if (km < bestKm) {
          bestKm = km;
          bestIndex = i;
        }
      }
      const [next] = remaining.splice(bestIndex, 1);
      result.push(next);
      cursor = next.place;
    }
    result.push(...dayStops.filter((s) => !include(s)));
  }
  return { ...trip, stops: stampSequence(result) };
}
