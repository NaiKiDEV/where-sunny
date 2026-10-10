import { describe, expect, it } from 'vitest';
import type { Place } from '../types';
import {
  addStop,
  moveStopToDay,
  moveStopWithinDay,
  orderByProximity,
  orderedStops,
  removeStop,
  stopDay,
  stopSeq,
  tripDayCount,
  type Trip,
  type TripStop,
} from './trip';

function place(key: string, lat: number, lon: number, name = key): Place {
  return { key, kind: 'city', name, country: 'XX', lat, lon, population: 1000 };
}

function trip(overrides: Partial<Trip> = {}): Trip {
  return { id: 't1', name: 'Trip', stops: [], createdAt: '2026-07-12T00:00:00Z', ...overrides };
}

function keys(stops: TripStop[]): string[] {
  return stops.map((s) => s.placeKey);
}

function dayOf(t: Trip, key: string): number {
  return stopDay(t.stops.find((s) => s.placeKey === key)!);
}

describe('addStop / removeStop', () => {
  it('appends in order and ignores duplicates', () => {
    let t = trip();
    t = addStop(t, place('a', 0, 0));
    t = addStop(t, place('b', 1, 1));
    t = addStop(t, place('a', 0, 0));
    expect(keys(t.stops)).toEqual(['a', 'b']);
  });

  it('removes a stop, leaving the rest ordered', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = removeStop(t, 'b');
    expect(keys(t.stops)).toEqual(['a', 'c']);
  });

  it('stamps a dense seq on every mutation', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    expect(t.stops.map((s) => s.seq)).toEqual([0, 1, 2]);

    t = removeStop(t, 'a');
    expect(t.stops.map((s) => s.seq)).toEqual([0, 1]);
  });
});

describe('stopSeq', () => {
  it('falls back to the array index so pre-seq saved trips order unchanged', () => {
    const legacy: TripStop[] = [
      { placeKey: 'a', place: place('a', 0, 0), day: 1 },
      { placeKey: 'b', place: place('b', 1, 1), day: 1 },
      { placeKey: 'c', place: place('c', 2, 2), day: 1 },
    ];
    expect(legacy.map((s, i) => stopSeq(s, i))).toEqual([0, 1, 2]);
    expect(keys(orderedStops(trip({ stops: legacy })))).toEqual(['a', 'b', 'c']);
  });

  it('prefers an explicit seq over the index', () => {
    const stops: TripStop[] = [
      { placeKey: 'a', place: place('a', 0, 0), day: 1, seq: 2 },
      { placeKey: 'b', place: place('b', 1, 1), day: 1, seq: 0 },
      { placeKey: 'c', place: place('c', 2, 2), day: 1, seq: 1 },
    ];
    expect(keys(orderedStops(trip({ stops })))).toEqual(['b', 'c', 'a']);
  });

  it('orders a half-migrated trip without dropping anything', () => {
    const stops: TripStop[] = [
      { placeKey: 'a', place: place('a', 0, 0), day: 1 },
      { placeKey: 'b', place: place('b', 1, 1), day: 1 },
      { placeKey: 'c', place: place('c', 2, 2), day: 1, seq: 0 },
    ];
    expect(keys(orderedStops(trip({ stops })))).toEqual(['a', 'c', 'b']);
  });
});

describe('days', () => {
  it('lands new stops on the current last day', () => {
    let t = trip();
    t = addStop(t, place('a', 0, 0));
    t = addStop(t, place('b', 1, 1));
    expect(tripDayCount(t)).toBe(1);
    t = moveStopToDay(t, 'b', 2);
    t = addStop(t, place('c', 2, 2));
    expect(dayOf(t, 'c')).toBe(2);
  });

  it('moves a stop to a new day, then compacts gaps on removal', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'c', 2);
    expect(dayOf(t, 'c')).toBe(2);
    expect(tripDayCount(t)).toBe(2);
    t = removeStop(t, 'a');
    t = removeStop(t, 'b');
    expect(stopDay(t.stops[0])).toBe(1);
    expect(tripDayCount(t)).toBe(1);
  });

  it('orders stops by day then within-day sequence', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'a', 2);
    expect(keys(orderedStops(t))).toEqual(['b', 'c', 'a']);
  });
});

describe('moveStopToDay', () => {
  it('opens exactly one new day past the last and keeps the rest put', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'c', 2);

    expect(tripDayCount(t)).toBe(2);
    expect(dayOf(t, 'a')).toBe(1);
    expect(dayOf(t, 'b')).toBe(1);
  });

  it('does not collapse a multi-day trip when a non-last stop moves out', () => {
    let t = trip();
    ['a', 'b'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'b', 2);
    expect(tripDayCount(t)).toBe(2);

    t = addStop(t, place('c', 3, 3));
    t = moveStopToDay(t, 'b', 3);
    expect(tripDayCount(t)).toBe(3);
    expect(dayOf(t, 'a')).toBe(1);
    expect(dayOf(t, 'c')).toBe(2);
    expect(dayOf(t, 'b')).toBe(3);
  });

  it('clamps above the ceiling instead of no-oping on the last stop', () => {
    let t = trip();
    ['a', 'b'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'b', 99);
    expect(dayOf(t, 'b')).toBe(2);
    expect(tripDayCount(t)).toBe(2);

    const again = moveStopToDay(t, 'b', 99);
    expect(dayOf(again, 'b')).toBe(2);
    expect(tripDayCount(again)).toBe(2);
  });

  it('clamps below 1', () => {
    let t = trip();
    ['a', 'b'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'b', 2);
    t = moveStopToDay(t, 'b', -4);
    expect(dayOf(t, 'b')).toBe(1);
    expect(tripDayCount(t)).toBe(1);
  });

  it('lands the stop at the end of the destination day', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'a', 2);
    t = moveStopToDay(t, 'b', 2);
    expect(keys(orderedStops(t))).toEqual(['c', 'a', 'b']);
  });

  it('never leaves the MAX_SAFE_INTEGER sentinel behind', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'a', 2);
    expect(t.stops.every((s) => s.seq !== undefined && s.seq < 10)).toBe(true);
  });

  it('ignores an unknown key', () => {
    const t = addStop(trip(), place('a', 0, 0));
    expect(moveStopToDay(t, 'nope', 2)).toBe(t);
  });
});

describe('moveStopWithinDay', () => {
  it('swaps a stop with its neighbour in the same day', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));

    t = moveStopWithinDay(t, 'c', -1);
    expect(keys(orderedStops(t))).toEqual(['a', 'c', 'b']);

    t = moveStopWithinDay(t, 'c', -1);
    expect(keys(orderedStops(t))).toEqual(['c', 'a', 'b']);

    t = moveStopWithinDay(t, 'c', 1);
    expect(keys(orderedStops(t))).toEqual(['a', 'c', 'b']);
  });

  it('returns the trip untouched at either end of a day', () => {
    let t = trip();
    ['a', 'b'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    expect(moveStopWithinDay(t, 'a', -1)).toBe(t);
    expect(moveStopWithinDay(t, 'b', 1)).toBe(t);
    expect(moveStopWithinDay(t, 'nope', 1)).toBe(t);
  });

  it('only reorders inside the stop own day', () => {
    let t = trip();
    ['a', 'b', 'c', 'd'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'c', 2);
    t = moveStopToDay(t, 'd', 2);
    expect(keys(orderedStops(t))).toEqual(['a', 'b', 'c', 'd']);

    t = moveStopWithinDay(t, 'd', -1);
    expect(keys(orderedStops(t))).toEqual(['a', 'b', 'd', 'c']);
    expect(dayOf(t, 'a')).toBe(1);
    expect(dayOf(t, 'b')).toBe(1);

    expect(moveStopWithinDay(t, 'd', -1)).toBe(t);
  });

  it('works on a legacy trip that has never carried a seq', () => {
    const stops: TripStop[] = [
      { placeKey: 'a', place: place('a', 0, 0), day: 1 },
      { placeKey: 'b', place: place('b', 1, 1), day: 1 },
    ];
    const t = moveStopWithinDay(trip({ stops }), 'b', -1);
    expect(keys(orderedStops(t))).toEqual(['b', 'a']);
    expect(t.stops.map((s) => s.seq)).toEqual([0, 1]);
  });
});

describe('orderByProximity', () => {
  it('greedily visits the nearest next stop from the origin', () => {
    let t = trip({ origin: { lat: 0, lon: 0, label: 'Home' } });
    t = addStop(t, place('far', 0, 10, 'Far'));
    t = addStop(t, place('near', 0, 1, 'Near'));
    t = addStop(t, place('mid', 0, 5, 'Mid'));
    expect(keys(orderByProximity(t).stops)).toEqual(['near', 'mid', 'far']);
    expect(keys(orderedStops(orderByProximity(t)))).toEqual(['near', 'mid', 'far']);
  });

  it('leaves trips of fewer than 3 stops untouched', () => {
    let t = trip({ origin: { lat: 0, lon: 0, label: 'Home' } });
    t = addStop(t, place('far', 0, 10));
    t = addStop(t, place('near', 0, 1));
    expect(keys(orderByProximity(t).stops)).toEqual(['far', 'near']);
  });

  it('optimizes each day separately', () => {
    let t = trip({ origin: { lat: 0, lon: 0, label: 'Home' } });
    t = addStop(t, place('far', 0, 10));
    t = addStop(t, place('near', 0, 1));
    t = addStop(t, place('mid', 0, 5));
    t = moveStopToDay(t, 'near', 2);
    t = moveStopToDay(t, 'far', 2);
    expect(keys(orderedStops(orderByProximity(t)))).toEqual(['mid', 'near', 'far']);
  });

  it('keeps excluded stops but never routes through them', () => {
    let t = trip({ origin: { lat: 0, lon: 0, label: 'Home' } });
    t = addStop(t, place('banned', 0, 1));
    t = addStop(t, place('far', 0, 10));
    t = addStop(t, place('mid', 0, 5));

    const optimized = orderByProximity(t, (s) => s.placeKey !== 'banned');
    expect(keys(orderedStops(optimized))).toEqual(['mid', 'far', 'banned']);
    expect(optimized.stops).toHaveLength(3);
  });
});
