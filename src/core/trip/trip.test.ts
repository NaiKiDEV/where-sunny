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
  tripLegs,
  tripTotalKm,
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

    t = removeStop(t, 'a'); // the gap must close, not leave b at seq 1
    expect(t.stops.map((s) => s.seq)).toEqual([0, 1]);
  });
});

describe('stopSeq', () => {
  it('falls back to the array index so pre-seq saved trips order unchanged', () => {
    // Exactly what a trip rehydrated from localStorage looks like: day, no seq.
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
    // One stop carries a stamped seq, the rest are still legacy index-ordered.
    // c claims position 0, so it sorts ahead of legacy b at index 1; the tie with
    // legacy a (also index 0) breaks on array position, keeping the sort stable.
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
    t = addStop(t, place('c', 2, 2)); // lands on the last day (2)
    expect(dayOf(t, 'c')).toBe(2);
  });

  it('moves a stop to a new day, then compacts gaps on removal', () => {
    let t = trip();
    ['a', 'b', 'c'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'c', 2);
    expect(dayOf(t, 'c')).toBe(2);
    expect(tripDayCount(t)).toBe(2);
    t = removeStop(t, 'a'); // day 1 still has b, no gap
    t = removeStop(t, 'b'); // day 1 now empty -> c's day 2 compacts to day 1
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
    // The old relative mover normalized {1,3} back to {1,2} and silently merged
    // days; moving b off day 1 must leave a two-day trip, not a one-day one.
    let t = trip();
    ['a', 'b'].forEach((k, i) => (t = addStop(t, place(k, i, i))));
    t = moveStopToDay(t, 'b', 2);
    expect(tripDayCount(t)).toBe(2);

    t = addStop(t, place('c', 3, 3)); // day 2, alongside b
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
    expect(dayOf(t, 'b')).toBe(2); // clamped to tripDayCount + 1
    expect(tripDayCount(t)).toBe(2);

    // Pushing the only stop on the last day further is a genuine no-op, and the
    // day count is what the UI checks to disable the control.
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
    t = moveStopToDay(t, 'a', 2); // a alone on day 2
    t = moveStopToDay(t, 'b', 2); // b joins it, behind a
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

    t = moveStopWithinDay(t, 'd', -1); // swap within day 2 only
    expect(keys(orderedStops(t))).toEqual(['a', 'b', 'd', 'c']);
    expect(dayOf(t, 'a')).toBe(1);
    expect(dayOf(t, 'b')).toBe(1);

    // First of day 2 cannot climb into day 1.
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

describe('tripLegs / tripTotalKm', () => {
  it('includes the origin leg and sums consecutive distances', () => {
    let t = trip({ origin: { lat: 0, lon: 0, label: 'Home' } });
    t = addStop(t, place('a', 0, 1, 'A'));
    t = addStop(t, place('b', 0, 2, 'B'));
    const legs = tripLegs(t);
    expect(legs.map((l) => `${l.from}→${l.to}`)).toEqual(['Home→A', 'A→B']);
    expect(tripTotalKm(t)).toBeCloseTo(legs[0].km + legs[1].km, 5);
    expect(tripTotalKm(t)).toBeGreaterThan(0);
  });

  it('omits the origin leg when there is no origin', () => {
    let t = trip();
    t = addStop(t, place('a', 0, 1, 'A'));
    t = addStop(t, place('b', 0, 2, 'B'));
    expect(tripLegs(t)).toHaveLength(1);
  });

  it('follows a within-day reorder', () => {
    let t = trip({ origin: { lat: 0, lon: 0, label: 'Home' } });
    t = addStop(t, place('a', 0, 1, 'A'));
    t = addStop(t, place('b', 0, 2, 'B'));
    t = moveStopWithinDay(t, 'b', -1);
    expect(tripLegs(t).map((l) => `${l.from}→${l.to}`)).toEqual(['Home→B', 'B→A']);
  });
});

describe('orderByProximity', () => {
  it('greedily visits the nearest next stop from the origin', () => {
    let t = trip({ origin: { lat: 0, lon: 0, label: 'Home' } });
    // deliberately out of order: far, near, mid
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
    // Day 1 holds mid alone; day 2 chains on from it: near is 4° away, far 5°.
    expect(keys(orderedStops(orderByProximity(t)))).toEqual(['mid', 'near', 'far']);
  });

  it('keeps excluded stops but never routes through them', () => {
    let t = trip({ origin: { lat: 0, lon: 0, label: 'Home' } });
    t = addStop(t, place('banned', 0, 1)); // nearest, but hidden from the user
    t = addStop(t, place('far', 0, 10));
    t = addStop(t, place('mid', 0, 5));

    const optimized = orderByProximity(t, (s) => s.placeKey !== 'banned');
    // Visible stops sequence from the origin; the hidden one is parked at the end
    // rather than dropped, so nothing is silently lost from a saved trip.
    expect(keys(orderedStops(optimized))).toEqual(['mid', 'far', 'banned']);
    expect(optimized.stops).toHaveLength(3);
  });
});
