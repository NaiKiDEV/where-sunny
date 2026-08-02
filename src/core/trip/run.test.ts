import { describe, expect, it } from 'vitest';
import type { LatLon } from '../types';
import {
  ARRIVAL_CONFIRM_FIXES,
  ARRIVAL_RADIUS_KM,
  applyFix,
  currentStop,
  goBack,
  hasArrived,
  isTripComplete,
  skipToNext,
  startRun,
  type RunFix,
  type TripRun,
} from './run';
import type { TripStop } from './trip';

function stop(key: string, lat: number, lon: number): TripStop {
  return {
    placeKey: key,
    place: { key, kind: 'city', name: key, country: 'XX', lat, lon, population: 1000 },
  };
}

function fix(coord: LatLon, accuracyM: number | null = 12): RunFix {
  return { coord, accuracyM };
}

/** Deterministic ~40 m wobble around a parked position. */
function jitter(center: LatLon, count: number, accuracyM: number | null = 12): RunFix[] {
  return Array.from({ length: count }, (_, i) =>
    fix(
      {
        lat: center.lat + Math.sin(i * 2.4) * 0.0004,
        lon: center.lon + Math.cos(i * 1.7) * 0.0004,
      },
      accuracyM,
    ),
  );
}

/** Fixes along the way from one point to another, ending parked at `to`. */
function travel(from: LatLon, to: LatLon, accuracyM: number | null = 12): RunFix[] {
  const steps = 6;
  const enRoute = Array.from({ length: steps }, (_, i) =>
    fix(
      {
        lat: from.lat + ((to.lat - from.lat) * i) / steps,
        lon: from.lon + ((to.lon - from.lon) * i) / steps,
      },
      accuracyM,
    ),
  );
  return [...enRoute, fix(to, accuracyM), fix(to, accuracyM)];
}

function drive(run: TripRun, stops: TripStop[], fixes: RunFix[]): TripRun {
  return fixes.reduce((acc, f, i) => applyFix(acc, stops, f, `2026-07-31T10:${String(i).padStart(2, '0')}:00.000Z`), run);
}

const HOME: LatLon = { lat: 0.5, lon: 0.5 };
const A = stop('a', 0, 0);
const B = stop('b', 1, 0);
const HOME_STOP = stop('home', HOME.lat, HOME.lon);

describe('startRun cursor seeding', () => {
  it('does not seed past the final stop of a loop just because you are standing on it', () => {
    // Home -> A -> B -> Home. The driver is on the driveway; the last stop is
    // underfoot but the first two have not been visited.
    const stops = [A, B, HOME_STOP];
    const run = startRun(stops, HOME);

    expect(run.cursor).toBe(0);
    expect(run.arrivals).toEqual({});
    expect(isTripComplete(run, stops)).toBe(false);
  });

  it('stays put through a whole session of parked jitter at the loop origin', () => {
    const stops = [A, B, HOME_STOP];
    const after = drive(startRun(stops, HOME), stops, jitter(HOME, 120));

    expect(after.cursor).toBe(0);
    expect(isTripComplete(after, stops)).toBe(false);
    expect(currentStop(after, stops)?.placeKey).toBe('a');
  });

  it('advances past leading stops the driver already occupies', () => {
    const stops = [A, B];
    const run = startRun(stops, { lat: 0, lon: 0 }, '2026-07-31T09:00:00.000Z');

    expect(run.cursor).toBe(1);
    expect(run.arrivals).toEqual({ a: '2026-07-31T09:00:00.000Z' });
    expect(run.departed).toBe(true); // B is 111 km away, no fix needed to prove it
  });

  it('completes a single-stop trip the driver is already standing at', () => {
    const stops = [A];
    const run = startRun(stops, { lat: 0.001, lon: 0.001 });

    expect(run.cursor).toBe(1);
    expect(currentStop(run, stops)).toBeNull();
    expect(isTripComplete(run, stops)).toBe(true);
  });

  it('scans a prefix only - a later stop underfoot is still driven to', () => {
    const stops = [B, A]; // driver is at A, but B comes first
    const run = startRun(stops, { lat: 0, lon: 0 });

    expect(run.cursor).toBe(0);
    expect(run.arrivals).toEqual({});
  });

  it('holds the departure guard closed when it starts without a fix', () => {
    const stops = [A, B];
    const run = startRun(stops, null);

    expect(run.departed).toBe(false);
    // Parked at stop A the whole time: the guard never opens, nothing latches.
    const after = drive(run, stops, jitter({ lat: 0, lon: 0 }, 30));
    expect(after.departed).toBe(false);
    expect(after.arrivals).toEqual({});
  });
});

describe('departure guard and latched arrival', () => {
  const stops = [A, B];

  it('needs consecutive qualifying fixes before it latches', () => {
    let run = startRun(stops, HOME);
    expect(ARRIVAL_CONFIRM_FIXES).toBe(2);

    run = applyFix(run, stops, fix({ lat: 0, lon: 0 }), 'first');
    expect(run.nearFixes).toBe(1);
    expect(run.arrivals).toEqual({});

    run = applyFix(run, stops, fix({ lat: 0, lon: 0 }), 'second');
    expect(run.arrivals).toEqual({ a: 'second' });
    expect(run.cursor).toBe(1);
    expect(run.departed).toBe(false); // must leave A again before B can latch
  });

  it('resets the streak when a fix strays back out of the radius', () => {
    let run = startRun(stops, HOME);
    run = applyFix(run, stops, fix({ lat: 0, lon: 0 }), 't1');
    expect(run.nearFixes).toBe(1);

    run = applyFix(run, stops, fix({ lat: 0.05, lon: 0 }), 't2'); // ~5.6 km out
    expect(run.nearFixes).toBe(0);
    expect(run.arrivals).toEqual({});
  });

  it('never re-evaluates a latched arrival', () => {
    let run = startRun(stops, HOME);
    run = drive(run, stops, [fix({ lat: 0, lon: 0 }), fix({ lat: 0, lon: 0 })]);
    const latched = run.arrivals.a;
    expect(latched).toBeDefined();

    // Cursor is on B now; go back to A and sit on it. The record must not move.
    run = goBack(run);
    run = drive(run, stops, jitter({ lat: 0, lon: 0 }, 40));
    expect(run.arrivals.a).toBe(latched);
    expect(run.cursor).toBe(0);
  });

  it('returns the identical run object when a fix changes nothing', () => {
    const run = startRun(stops, HOME);
    const same = applyFix(run, stops, fix(HOME), 'now');
    expect(same).toBe(run);
  });

  it('ignores fixes once every stop is behind the cursor', () => {
    const run: TripRun = { cursor: 2, arrivals: { a: 'x', b: 'y' }, departed: true, nearFixes: 0 };
    expect(applyFix(run, stops, fix({ lat: 1, lon: 0 }), 'now')).toBe(run);
  });
});

describe('GPS accuracy gate', () => {
  const stops = [A, B];

  it('refuses to latch while the accuracy circle is wider than the radius', () => {
    let run = startRun(stops, HOME);
    const sloppy = fix({ lat: 0, lon: 0 }, ARRIVAL_RADIUS_KM * 1000 + 1);

    run = drive(run, stops, [sloppy, sloppy, sloppy, sloppy]);
    expect(run.arrivals).toEqual({});
    expect(run.nearFixes).toBe(0);
    expect(run.cursor).toBe(0);
  });

  it('latches once accuracy tightens up', () => {
    let run = startRun(stops, HOME);
    run = drive(run, stops, [fix({ lat: 0, lon: 0 }, 3000), fix({ lat: 0, lon: 0 }, 25), fix({ lat: 0, lon: 0 }, 25)]);
    expect(hasArrived(run, 'a')).toBe(true);
  });

  it('breaks a streak with one sloppy fix in the middle', () => {
    let run = startRun(stops, HOME);
    run = applyFix(run, stops, fix({ lat: 0, lon: 0 }, 25), 't1');
    expect(run.nearFixes).toBe(1);
    run = applyFix(run, stops, fix({ lat: 0, lon: 0 }, 4000), 't2');
    expect(run.nearFixes).toBe(0);
    expect(run.arrivals).toEqual({});
  });

  it('accepts fixes from a device that reports no accuracy at all', () => {
    let run = startRun(stops, HOME);
    run = drive(run, stops, [fix({ lat: 0, lon: 0 }, null), fix({ lat: 0, lon: 0 }, null)]);
    expect(hasArrived(run, 'a')).toBe(true);
  });
});

describe('collinear out-and-back', () => {
  // Origin (0,0) -> MID -> FAR -> back to the origin: legs 1 and 2 run along the
  // same line, so projection-based progress cannot tell outbound from return.
  const MID = stop('mid', 0.5, 0);
  const FAR = stop('far', 1, 0);
  const BACK = stop('back', 0, 0);
  const stops = [MID, FAR, BACK];

  const START: LatLon = { lat: 0, lon: 0 };
  const AT_MID: LatLon = { lat: 0.5, lon: 0 };
  const AT_FAR: LatLon = { lat: 1, lon: 0 };

  it('walks the stops in order and only completes on the real return', () => {
    let run = startRun(stops, START);
    expect(run.cursor).toBe(0);

    run = drive(run, stops, travel(START, AT_MID));
    expect(run.cursor).toBe(1);
    expect(isTripComplete(run, stops)).toBe(false);

    run = drive(run, stops, travel(AT_MID, AT_FAR));
    expect(run.cursor).toBe(2);
    expect(isTripComplete(run, stops)).toBe(false);

    // Retrace: passing back through MID must not re-latch it or finish the trip.
    const beforeRetrace = run.arrivals;
    run = drive(run, stops, travel(AT_FAR, AT_MID));
    expect(run.arrivals).toEqual(beforeRetrace);
    expect(isTripComplete(run, stops)).toBe(false);

    run = drive(run, stops, travel(AT_MID, START));
    expect(isTripComplete(run, stops)).toBe(true);
    expect(Object.keys(run.arrivals).sort()).toEqual(['back', 'far', 'mid']);
  });

  it('stays complete through a long park at the destination', () => {
    let run = startRun(stops, START);
    run = drive(run, stops, travel(START, AT_MID));
    run = drive(run, stops, travel(AT_MID, AT_FAR));
    run = drive(run, stops, travel(AT_FAR, START));
    const arrivedAt = run.arrivals.back;
    expect(arrivedAt).toBeDefined();

    run = drive(run, stops, jitter(START, 200));
    expect(isTripComplete(run, stops)).toBe(true);
    expect(run.arrivals.back).toBe(arrivedAt);
  });

  it('does not latch the next stop while parked at the previous one', () => {
    let run = startRun(stops, START);
    run = drive(run, stops, travel(START, AT_MID));
    expect(run.cursor).toBe(1);
    expect(run.departed).toBe(false);

    run = drive(run, stops, jitter(AT_MID, 20));
    expect(run.cursor).toBe(1);
    expect(run.arrivals.far).toBeUndefined();
  });
});

describe('manual overrides', () => {
  const stops = [A, B, HOME_STOP];

  it('skips a stop without inventing an arrival for it', () => {
    let run = startRun(stops, HOME);
    run = skipToNext(run);

    expect(run.cursor).toBe(1);
    expect(hasArrived(run, 'a')).toBe(false);

    run = drive(run, stops, travel(HOME, { lat: 1, lon: 0 }));
    expect(hasArrived(run, 'b')).toBe(true);

    run = drive(run, stops, travel({ lat: 1, lon: 0 }, HOME));
    expect(isTripComplete(run, stops)).toBe(true);
    expect(hasArrived(run, 'a')).toBe(false); // skipped stays skipped
  });

  it('latches a stop the driver skips straight onto', () => {
    // Standing at B, decide to drop A. Re-arming the departure guard here would
    // wait forever for a departure from a stop already underfoot.
    const atB: LatLon = { lat: 1, lon: 0 };
    let run = startRun(stops, atB);
    expect(run.cursor).toBe(0);

    run = skipToNext(run);
    run = drive(run, stops, jitter(atB, 4));
    expect(hasArrived(run, 'b')).toBe(true);
    expect(hasArrived(run, 'a')).toBe(false);
  });

  it('goes back a stop and refuses to go back past the first', () => {
    let run = startRun(stops, HOME);
    run = skipToNext(run);
    run = skipToNext(run);
    expect(run.cursor).toBe(2);

    run = goBack(run);
    expect(run.cursor).toBe(1);
    expect(currentStop(run, stops)?.placeKey).toBe('b');

    run = goBack(run);
    expect(run.cursor).toBe(0);
    expect(goBack(run)).toBe(run);
  });

  it('leaves the departure guard alone on a manual move', () => {
    const run = startRun(stops, HOME);
    expect(run.departed).toBe(true);
    expect(skipToNext(run).departed).toBe(true);
    expect(goBack(skipToNext(run)).departed).toBe(true);
    // Only an automatic arrival re-arms it - the case the guard exists for.
    expect(skipToNext(run).nearFixes).toBe(0);
  });

  it('reports no trip completion when the last stop was skipped', () => {
    let run = startRun(stops, HOME);
    run = skipToNext(skipToNext(skipToNext(run)));

    expect(currentStop(run, stops)).toBeNull();
    expect(isTripComplete(run, stops)).toBe(false);
  });
});

describe('isTripComplete', () => {
  it('is false for an empty stop list', () => {
    expect(isTripComplete(startRun([], HOME), [])).toBe(false);
  });
});
