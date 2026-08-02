import { describe, expect, it } from 'vitest';
import { haversineKm } from '../geo';
import type { LatLon } from '../types';
import { deriveTripHud, OFF_ROUTE_KM, type TripHud } from './hud';
import { applyFix, skipToNext, startRun, type RunFix, type TripRun } from './run';
import type { TripStop } from './trip';

function stop(key: string, lat: number, lon: number): TripStop {
  return {
    placeKey: key,
    place: { key, kind: 'city', name: key.toUpperCase(), country: 'XX', lat, lon, population: 1000 },
  };
}

function fix(coord: LatLon, accuracyM: number | null = 12): RunFix {
  return { coord, accuracyM };
}

/** Deterministic ~40 m wobble around a parked position. */
function jitter(center: LatLon, count: number): RunFix[] {
  return Array.from({ length: count }, (_, i) =>
    fix({
      lat: center.lat + Math.sin(i * 2.4) * 0.0004,
      lon: center.lon + Math.cos(i * 1.7) * 0.0004,
    }),
  );
}

/** Fixes along the way from one point to another, ending parked at `to`. */
function travel(from: LatLon, to: LatLon): RunFix[] {
  const steps = 6;
  const enRoute = Array.from({ length: steps }, (_, i) =>
    fix({
      lat: from.lat + ((to.lat - from.lat) * i) / steps,
      lon: from.lon + ((to.lon - from.lon) * i) / steps,
    }),
  );
  return [...enRoute, fix(to), fix(to)];
}

// Home -> A -> B -> Home. Home is both the origin anchor and the final stop, so
// the closing chain leg ends where the drive began - the shape that made the old
// geometry-only HUD report "finished" before the car had moved.
const HOME: LatLon = { lat: 0.5, lon: 0.5 };
const A = stop('a', 0, 0);
const B = stop('b', 1, 0);
const HOME_STOP = stop('home', HOME.lat, HOME.lon);
const LOOP_STOPS: TripStop[] = [A, B, HOME_STOP];

function loopChain(): LatLon[] {
  return [HOME, ...LOOP_STOPS.map((s) => ({ lat: s.place.lat, lon: s.place.lon }))];
}

/**
 * Fold every fix in, deriving the HUD after each one. Mirrors the component: one
 * fix in, one frame out, so an assertion can cover a whole session rather than
 * only its final state.
 */
function replay(
  run: TripRun,
  stops: TripStop[],
  chain: LatLon[],
  fixes: RunFix[],
): { run: TripRun; frames: TripHud[] } {
  const frames: TripHud[] = [];
  const finalRun = fixes.reduce((acc, f, i) => {
    const next = applyFix(acc, stops, f, `2026-07-31T10:${String(i).padStart(2, '0')}:00.000Z`);
    frames.push(deriveTripHud({ run: next, stops, chain, live: f.coord }));
    return next;
  }, run);
  return { run: finalRun, frames };
}

describe('deriveTripHud parked at the home stop of a loop', () => {
  it('never reports complete, holds "stop 1 of 3", and keeps a real distance', () => {
    const chain = loopChain();
    const { frames } = replay(startRun(LOOP_STOPS, HOME), LOOP_STOPS, chain, jitter(HOME, 120));

    expect(frames).toHaveLength(120);
    for (const hud of frames) {
      expect(hud.tripComplete).toBe(false);
      expect(hud.noStopsLeft).toBe(false);
      expect(hud.stopNumber).toBe(1);
      expect(hud.stopCount).toBe(3);
      expect(hud.nextStop?.placeKey).toBe('a');
      // ~78 km to stop A. The bug reported ~0: the closing leg ends underfoot.
      expect(hud.distanceToNextKm).toBeGreaterThan(50);
    }
  });

  it('exercises the guard: the projection really does snap to the closing leg here', () => {
    // Without this the scenario above could pass for the wrong reason - a session
    // where the projection happened to stay on leg 0 never touches the fallback.
    const chain = loopChain();
    const { frames } = replay(startRun(LOOP_STOPS, HOME), LOOP_STOPS, chain, jitter(HOME, 120));

    const snappedPastCursor = frames.filter(
      (hud) => hud.progress !== null && hud.progress.nextVertexIndex - 1 !== hud.cursor,
    );
    expect(snappedPastCursor.length).toBeGreaterThan(0);
    for (const hud of snappedPastCursor) {
      expect(hud.progress!.directDistanceToNextKm).toBeLessThan(1); // "arrived home"
      expect(hud.distanceToNextKm).toBeGreaterThan(50); // ...but we report stop A
    }
  });
});

describe('deriveTripHud distance guard', () => {
  // The exact loop from progress.test.ts: parked 47 m from home, which is both
  // chain vertex 0 and chain vertex 3.
  const GUARD_A = stop('a', 0, 1);
  const GUARD_B = stop('b', 1, 1);
  const GUARD_HOME = stop('home', 0, 0);
  const GUARD_STOPS: TripStop[] = [GUARD_A, GUARD_B, GUARD_HOME];
  const GUARD_CHAIN: LatLon[] = [
    { lat: 0, lon: 0 },
    { lat: 0, lon: 1 },
    { lat: 1, lon: 1 },
    { lat: 0, lon: 0 },
  ];
  const PARKED: LatLon = { lat: 0.0003, lon: 0.0003 };

  it('measures against the cursor stop when the projection snaps to a later leg', () => {
    const run = startRun(GUARD_STOPS, PARKED);
    const hud = deriveTripHud({ run, stops: GUARD_STOPS, chain: GUARD_CHAIN, live: PARKED });

    // Precondition: the projection chose the closing leg, so its own "distance to
    // next" is measuring home - a stop the driver has not driven to yet.
    expect(hud.cursor).toBe(0);
    expect(hud.progress!.nextVertexIndex).toBe(3);
    expect(hud.progress!.directDistanceToNextKm).toBeLessThan(0.1);

    // The guard: the HUD measures the cursor stop, not the projected vertex.
    expect(hud.distanceToNextKm).toBeCloseTo(haversineKm(PARKED, GUARD_A.place), 9);
    expect(hud.distanceToNextKm).toBeGreaterThan(100);
  });

  it('uses the projection when its chosen vertex IS the cursor stop', () => {
    const midway: LatLon = { lat: 0.001, lon: 0.5 };
    const run = startRun(GUARD_STOPS, midway);
    const hud = deriveTripHud({ run, stops: GUARD_STOPS, chain: GUARD_CHAIN, live: midway });

    expect(hud.progress!.nextVertexIndex - 1).toBe(hud.cursor);
    expect(hud.distanceToNextKm).toBe(hud.progress!.directDistanceToNextKm);
  });

  it('never reports the projected distance, which clamps to 0 at a segment end', () => {
    // A degree past stop A along the leg: the projection clamps to t=1 and calls
    // the remaining leg distance 0, while the driver is 111 km beyond the vertex.
    const overshoot: LatLon = { lat: 0, lon: 2 };
    const run: TripRun = { cursor: 0, arrivals: {}, departed: true, nearFixes: 0 };
    const hud = deriveTripHud({ run, stops: GUARD_STOPS, chain: GUARD_CHAIN, live: overshoot });

    expect(hud.progress!.distanceToNextKm).toBeCloseTo(0, 6);
    expect(hud.distanceToNextKm).toBeGreaterThan(100);
  });
});

describe('deriveTripHud over a full drive', () => {
  it('completes only on the genuine return home', () => {
    const chain = loopChain();
    let run = startRun(LOOP_STOPS, HOME);
    const all: TripHud[] = [];

    const legs: [LatLon, LatLon][] = [
      [HOME, A.place],
      [A.place, B.place],
      [B.place, HOME],
    ];
    const reached: TripHud[] = [];
    for (const [from, to] of legs) {
      const played = replay(run, LOOP_STOPS, chain, travel(from, to));
      run = played.run;
      all.push(...played.frames);
      reached.push(played.frames[played.frames.length - 1]);
    }

    // Arrived at A: cursor on B, two of three behind us, still not finished.
    expect(reached[0].cursor).toBe(1);
    expect(reached[0].nextStop?.placeKey).toBe('b');
    expect(reached[0].stopNumber).toBe(2);
    expect(reached[0].tripComplete).toBe(false);

    expect(reached[1].cursor).toBe(2);
    expect(reached[1].nextStop?.placeKey).toBe('home');
    expect(reached[1].afterNextName).toBeNull();
    expect(reached[1].tripComplete).toBe(false);

    // Home again, this time having actually driven the loop.
    expect(reached[2].cursor).toBe(3);
    expect(reached[2].nextStop).toBeNull();
    expect(reached[2].noStopsLeft).toBe(true);
    expect(reached[2].tripComplete).toBe(true);
    expect(reached[2].finalStopName).toBe('HOME');
    expect(reached[2].distanceToNextKm).toBeNull();

    // And it was false for every single frame before that one.
    const completeBefore = all.slice(0, -1).filter((hud) => hud.tripComplete);
    expect(completeBefore).toEqual([]);
  });

  it('shrinks the remaining distance monotonically along a leg', () => {
    const chain = loopChain();
    const { frames } = replay(startRun(LOOP_STOPS, HOME), LOOP_STOPS, chain, travel(HOME, A.place));

    const enRoute = frames.slice(0, 5).map((hud) => hud.remainingKm!);
    for (let i = 1; i < enRoute.length; i++) {
      expect(enRoute[i]).toBeLessThan(enRoute[i - 1]);
    }
    // Whole loop from the driveway: 78 + 111 + 78 km, give or take the projection.
    expect(frames[0].remainingKm).toBeGreaterThan(250);
  });
});

describe('deriveTripHud with the last stop skipped', () => {
  it('resolves to no-stops-left without ever claiming the trip is complete', () => {
    const chain = loopChain();
    let run = startRun(LOOP_STOPS, HOME);
    run = replay(run, LOOP_STOPS, chain, travel(HOME, A.place)).run;
    run = replay(run, LOOP_STOPS, chain, travel(A.place, B.place)).run;
    run = skipToNext(run); // "not going home yet"

    const hud = deriveTripHud({ run, stops: LOOP_STOPS, chain, live: B.place });

    expect(hud.cursor).toBe(3);
    expect(hud.nextStop).toBeNull();
    expect(hud.noStopsLeft).toBe(true);
    expect(hud.tripComplete).toBe(false);
    expect(hud.distanceToNextKm).toBeNull();
    expect(hud.remainingKm).toBeNull();
    // The header still reads "Stop 3 of 3" rather than running past the count.
    expect(hud.stopNumber).toBe(3);
  });
});

describe('deriveTripHud leg fraction', () => {
  const EAST: TripStop[] = [stop('a', 0, 1), stop('b', 0, 2)];
  const EAST_CHAIN: LatLon[] = [
    { lat: 0, lon: 0 },
    { lat: 0, lon: 1 },
    { lat: 0, lon: 2 },
  ];
  const run: TripRun = { cursor: 0, arrivals: {}, departed: true, nearFixes: 0 };

  it('is alongLegKm / legKm', () => {
    const hud = deriveTripHud({ run, stops: EAST, chain: EAST_CHAIN, live: { lat: 0, lon: 0.25 } });
    expect(hud.legFraction).toBeCloseTo(hud.progress!.alongLegKm / hud.progress!.legKm, 12);
    expect(hud.legFraction).toBeCloseTo(0.25, 6);
  });

  it('clamps to 1 rather than overshooting past the leg end', () => {
    const hud = deriveTripHud({ run, stops: EAST, chain: EAST_CHAIN, live: { lat: 0, lon: 5 } });
    expect(hud.legFraction).toBe(1);
  });

  it('is null with no projection to measure', () => {
    const hud = deriveTripHud({ run, stops: EAST, chain: EAST_CHAIN, live: null });
    expect(hud.legFraction).toBeNull();
    expect(hud.progress).toBeNull();
    expect(hud.distanceToNextKm).toBeNull();
  });
});

describe('deriveTripHud edge frames', () => {
  it('shows the first stop before a run exists, without claiming progress', () => {
    const hud = deriveTripHud({ run: null, stops: LOOP_STOPS, chain: loopChain(), live: HOME });

    expect(hud.cursor).toBe(0);
    expect(hud.nextStop?.placeKey).toBe('a');
    expect(hud.stopNumber).toBe(1);
    expect(hud.noStopsLeft).toBe(false);
    expect(hud.tripComplete).toBe(false);
  });

  it('reports no stops left as false when the trip has no stops at all', () => {
    const run: TripRun = { cursor: 0, arrivals: {}, departed: true, nearFixes: 0 };
    const hud = deriveTripHud({ run, stops: [], chain: [], live: HOME });

    expect(hud.stopCount).toBe(0);
    expect(hud.stopNumber).toBe(1);
    expect(hud.noStopsLeft).toBe(false); // "no stops to drive to" is a different screen
    expect(hud.nextStop).toBeNull();
    expect(hud.finalStopName).toBeNull();
  });

  it('flags off-route past the threshold and not before it', () => {
    const chain: LatLon[] = [
      { lat: 0, lon: 0 },
      { lat: 0, lon: 2 },
    ];
    const stops = [stop('a', 0, 2)];
    const run: TripRun = { cursor: 0, arrivals: {}, departed: true, nearFixes: 0 };

    const near = deriveTripHud({ run, stops, chain, live: { lat: 0.05, lon: 1 } });
    expect(near.progress!.offRouteKm).toBeLessThan(OFF_ROUTE_KM);
    expect(near.offRoute).toBe(false);

    const far = deriveTripHud({ run, stops, chain, live: { lat: 0.5, lon: 1 } });
    expect(far.progress!.offRouteKm).toBeGreaterThan(OFF_ROUTE_KM);
    expect(far.offRoute).toBe(true);
  });
});
