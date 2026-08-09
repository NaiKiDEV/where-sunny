import { haversineKm } from '../geo';
import type { LatLon, Origin, Place } from '../types';


export interface TripStop {
  placeKey: string;
  place: Place;
  
  day?: number;
  
  seq?: number;
}


export interface Trip {
  id: string;
  name: string;
  
  origin?: Origin;
  stops: TripStop[];
  createdAt: string;
}

export interface TripLeg {
  from: string;
  to: string;
  km: number;
}


export function stopDay(stop: TripStop): number {
  return typeof stop.day === 'number' && stop.day >= 1 ? Math.floor(stop.day) : 1;
}


export function tripDayCount(trip: Trip): number {
  return trip.stops.length === 0 ? 0 : trip.stops.reduce((max, s) => Math.max(max, stopDay(s)), 1);
}


export function stopSeq(stop: TripStop, index: number): number {
  return typeof stop.seq === 'number' && Number.isFinite(stop.seq) ? stop.seq : index;
}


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


function stampSequence(ordered: TripStop[]): TripStop[] {
  const nextSeq = new Map<number, number>();
  return ordered.map((stop) => {
    const day = stopDay(stop);
    const seq = nextSeq.get(day) ?? 0;
    nextSeq.set(day, seq + 1);
    return { ...stop, day, seq };
  });
}


export function orderedStops(trip: Trip): TripStop[] {
  return inVisitingOrder(trip.stops);
}


function normalizeDays(stops: TripStop[]): TripStop[] {
  const used = [...new Set(stops.map(stopDay))].sort((a, b) => a - b);
  const remap = new Map(used.map((day, i) => [day, i + 1]));
  return stops.map((s) => ({ ...s, day: remap.get(stopDay(s)) ?? 1 }));
}

export function addStop(trip: Trip, place: Place): Trip {
  if (trip.stops.some((s) => s.placeKey === place.key)) return trip;
  
  
  const day = trip.stops.length === 0 ? 1 : tripDayCount(trip);
  const added = [...trip.stops, { placeKey: place.key, place, day }];
  return { ...trip, stops: stampSequence(inVisitingOrder(added)) };
}

export function removeStop(trip: Trip, placeKey: string): Trip {
  if (!trip.stops.some((s) => s.placeKey === placeKey)) return trip;
  const kept = normalizeDays(inVisitingOrder(trip.stops.filter((s) => s.placeKey !== placeKey)));
  return { ...trip, stops: stampSequence(kept) };
}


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


export function moveStopToDay(trip: Trip, placeKey: string, targetDay: number): Trip {
  if (!trip.stops.some((s) => s.placeKey === placeKey)) return trip;
  const ceiling = tripDayCount(trip) + 1;
  const day = Math.min(Math.max(1, Math.floor(targetDay)), ceiling);
  
  
  const moved = trip.stops.map((s) =>
    s.placeKey === placeKey ? { ...s, day, seq: Number.MAX_SAFE_INTEGER } : s,
  );
  return { ...trip, stops: stampSequence(normalizeDays(inVisitingOrder(moved))) };
}

export function renameTrip(trip: Trip, name: string): Trip {
  const trimmed = name.trim();
  return trimmed && trimmed !== trip.name ? { ...trip, name: trimmed } : trip;
}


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
