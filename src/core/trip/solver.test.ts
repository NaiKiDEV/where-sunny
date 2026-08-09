import { describe, expect, it } from 'vitest';
import { MIN_AVG_SCORE } from '../outlook/windowSearch';
import { estimatedDriveMinutes } from '../routing/estimate';
import type { Origin, Place } from '../types';
import {
  MUST_INCLUDE_MAX_KEYS,
  solveTrip,
  type SolverInput,
  type SolverParams,
  type SolverPlace,
  type SolverResult,
  type Suggestion,
  type SuggestionKind,
} from './solver';

const HOME: Origin = { lat: 0, lon: 0, label: 'Home' };

function place(key: string, lon: number): Place {
  return { key, kind: 'city', name: key, country: 'XX', lat: 0, lon, population: 10_000 };
}

function candidate(key: string, lon: number, scoreByDate: (number | null)[]): SolverPlace {
  return { key, place: place(key, lon), scoreByDate };
}

function dates(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `2026-06-${String(i + 1).padStart(2, '0')}`);
}

function flat(score: number | null, count: number): (number | null)[] {
  return Array.from({ length: count }, () => score);
}

function minutesFor(degrees: number): number {
  return estimatedDriveMinutes(HOME, { lat: 0, lon: degrees });
}

function params(overrides: Partial<SolverParams> = {}): SolverParams {
  return { maxDriveMinutesPerDay: minutesFor(2), shape: 'one-way', minNights: 2, ...overrides };
}

function input(overrides: Partial<SolverInput> = {}): SolverInput {
  const range = overrides.dates ?? dates(4);
  return {
    origin: HOME,
    originScoreByDate: flat(40, range.length),
    dates: range,
    places: [],
    params: params(),
    ...overrides,
  };
}

function keysOf(suggestion: Suggestion): string[] {
  return suggestion.stops.map((stop) => stop.placeKey);
}

function ofKind(result: SolverResult, kind: SuggestionKind): Suggestion | undefined {
  return result.suggestions.find((suggestion) => suggestion.kind === kind);
}

function kindsOf(result: SolverResult): SuggestionKind[] {
  return result.suggestions.map((suggestion) => suggestion.kind);
}

function expectWellFormed(suggestion: Suggestion, dayCount: number, minNights: number): void {
  let nextDay = 1;
  suggestion.stops.forEach((stop, i) => {
    expect(stop.day).toBe(nextDay);
    expect(stop.nights).toBeGreaterThanOrEqual(1);
    if (i < suggestion.stops.length - 1) expect(stop.nights).toBeGreaterThanOrEqual(minNights);
    nextDay += stop.nights;
  });
  expect(nextDay - 1).toBe(dayCount);
}

describe('choosing where to go', () => {
  it('prefers a sunny reachable place over a grey nearby one', () => {
    const range = dates(4);
    const result = solveTrip(
      input({
        dates: range,
        originScoreByDate: flat(50, 4),
        places: [candidate('grey', 0.2, flat(58, 4)), candidate('sunny', 1, flat(88, 4))],
        params: params({ maxDriveMinutesPerDay: minutesFor(1.5) }),
      }),
    );

    expect(result.declineReason).toBeNull();
    expect(keysOf(result.suggestions[0])).toEqual(['sunny']);
    expect(keysOf(ofKind(result, 'best-sun') as Suggestion)).toEqual(['sunny']);
    expectWellFormed(result.suggestions[0], range.length, 2);
  });

  it('never suggests a brilliant place beyond the daily drive limit', () => {
    const result = solveTrip(
      input({
        places: [candidate('near', 1, flat(60, 4)), candidate('brilliant', 5, flat(99, 4))],
        params: params({ maxDriveMinutesPerDay: minutesFor(1.5) }),
      }),
    );

    expect(result.suggestions.every((s) => !keysOf(s).includes('brilliant'))).toBe(true);
    expect(keysOf(result.suggestions[0])).toEqual(['near']);
  });

  it('reports the whole-range average and the gap to staying home', () => {
    const result = solveTrip(
      input({
        originScoreByDate: flat(45, 4),
        places: [candidate('sun', 1, [90, 80, 90, 80])],
      }),
    );

    expect(result.stayingHomeAvg).toBe(45);
    expect(result.suggestions[0].avgScore).toBe(85);
    expect(result.suggestions[0].vsStayingHome).toBe(40);
  });

  it('averages the staying-home control over the days home can be scored', () => {
    const result = solveTrip(
      input({
        originScoreByDate: [80, null, null, 80],
        places: [candidate('sun', 1, flat(90, 4))],
      }),
    );

    expect(result.stayingHomeAvg).toBe(80);
    expect(result.suggestions[0].vsStayingHome).toBe(10);
  });
});

describe('minimum stay', () => {
  it('never opens a block shorter than the minimum except at the end', () => {
    const range = dates(6);
    const result = solveTrip(
      input({
        dates: range,
        originScoreByDate: flat(40, 6),
        places: [
          candidate('a', 0.5, [95, 95, 60, 60, 60, 60]),
          candidate('b', 1, [60, 60, 95, 95, 60, 60]),
          candidate('c', 1.5, [60, 60, 60, 60, 95, 95]),
        ],
        params: params({ minNights: 3 }),
      }),
    );

    expect(result.suggestions.length).toBeGreaterThan(0);
    for (const suggestion of result.suggestions) expectWellFormed(suggestion, 6, 3);
  });

  it('still answers a range too short to hold one full stay', () => {
    const range = dates(2);
    const result = solveTrip(
      input({
        dates: range,
        originScoreByDate: flat(40, 2),
        places: [candidate('sun', 1, flat(90, 2))],
        params: params({ minNights: 5 }),
      }),
    );

    expect(result.declineReason).toBeNull();
    expect(result.suggestions[0].stops).toHaveLength(1);
    expect(result.suggestions[0].stops[0]).toMatchObject({ day: 1, nights: 2 });
  });
});

describe('null scores', () => {
  it('breaks a block instead of averaging the missing day as zero', () => {
    const range = dates(4);
    const result = solveTrip(
      input({
        dates: range,
        originScoreByDate: flat(40, 4),
        places: [
          candidate('gap', 0.2, [99, null, 99, 99]),
          candidate('steady', 1.5, flat(56, 4)),
        ],
        params: params({ minNights: 1 }),
      }),
    );

    expect(keysOf(result.suggestions[0])).toEqual(['steady', 'gap']);
    expect(result.suggestions[0].avgScore).toBe(77.5);
    expect(
      result.suggestions.every((s) =>
        s.stops.every((stop) => stop.placeKey !== 'gap' || stop.day > 2),
      ),
    ).toBe(true);
  });
});

describe('trip shape', () => {
  const range = dates(4);
  const reachable = {
    dates: range,
    originScoreByDate: flat(40, 4),
    places: [candidate('a', 1, flat(60, 4)), candidate('b', 2, flat(99, 4))],
  };

  it('lets a one-way trip finish out of reach of the origin', () => {
    const result = solveTrip(
      input({ ...reachable, params: params({ maxDriveMinutesPerDay: minutesFor(1.2) }) }),
    );

    expect(keysOf(result.suggestions[0])).toEqual(['a', 'b']);
  });

  it('makes a loop end within reach of the origin and charges the leg home', () => {
    const result = solveTrip(
      input({
        ...reachable,
        params: params({ maxDriveMinutesPerDay: minutesFor(1.2), shape: 'loop' }),
      }),
    );

    expect(keysOf(result.suggestions[0])).toEqual(['a']);
    expect(result.suggestions[0].totalEstimatedMinutes).toBeCloseTo(2 * minutesFor(1), 6);
  });
});

describe('declining', () => {
  it('returns nothing for an empty date range', () => {
    const result = solveTrip(input({ dates: [], originScoreByDate: [], places: [] }));
    expect(result).toEqual({ suggestions: [], stayingHomeAvg: null, declineReason: 'no-data' });
  });

  it('returns nothing when no candidate can be scored', () => {
    const result = solveTrip(
      input({ places: [candidate('a', 1, flat(null, 4)), candidate('b', 1.2, flat(null, 4))] }),
    );
    expect(result.suggestions).toEqual([]);
    expect(result.declineReason).toBe('no-data');
  });

  it('returns nothing when nothing is within the daily drive limit', () => {
    const result = solveTrip(
      input({
        places: [candidate('far', 3, flat(95, 4))],
        params: params({ maxDriveMinutesPerDay: 1 }),
      }),
    );
    expect(result.declineReason).toBe('no-reachable-places');
  });

  it('returns nothing when there are no candidates at all', () => {
    expect(solveTrip(input({ places: [] })).declineReason).toBe('no-reachable-places');
  });

  it('returns nothing when every stay would fall below the recommendation floor', () => {
    const below = MIN_AVG_SCORE - 1;
    const result = solveTrip(
      input({
        originScoreByDate: flat(20, 4),
        places: [candidate('a', 1, flat(below, 4)), candidate('b', 1.5, flat(below, 4))],
      }),
    );

    expect(result.suggestions).toEqual([]);
    expect(result.declineReason).toBe('below-floor');
    expect(result.stayingHomeAvg).toBe(20);
  });

  it('returns nothing when staying home is as good as going', () => {
    const result = solveTrip(
      input({
        originScoreByDate: flat(80, 4),
        places: [candidate('a', 1, flat(60, 4)), candidate('b', 1.5, flat(62, 4))],
      }),
    );

    expect(result.suggestions).toEqual([]);
    expect(result.declineReason).toBe('not-worth-leaving');
  });

  it('holds the line on a gain too small to see, and yields just above it', () => {
    const marginal = solveTrip(
      input({ originScoreByDate: flat(60, 4), places: [candidate('a', 1, flat(64, 4))] }),
    );
    expect(marginal.declineReason).toBe('not-worth-leaving');

    const worthwhile = solveTrip(
      input({ originScoreByDate: flat(60, 4), places: [candidate('a', 1, flat(66, 4))] }),
    );
    expect(worthwhile.declineReason).toBeNull();
    expect(worthwhile.suggestions[0].vsStayingHome).toBe(6);
  });
});

describe('diversity', () => {
  it('collapses suggestions that are the same answer twice', () => {
    const result = solveTrip(
      input({ places: [candidate('only', 1, flat(90, 4))] }),
    );

    expect(result.suggestions).toHaveLength(1);
  });

  it('keeps genuinely different itineraries', () => {
    const result = solveTrip(
      input({
        originScoreByDate: flat(40, 4),
        places: [
          candidate('close', 0.3, flat(70, 4)),
          candidate('mid', 1.4, flat(72, 4)),
          candidate('distant', 2.4, flat(74, 4)),
        ],
        params: params({ maxDriveMinutesPerDay: minutesFor(2.5) }),
      }),
    );

    expect(result.suggestions.length).toBeGreaterThan(1);
    const first = new Set(keysOf(result.suggestions[0]));
    const second = keysOf(result.suggestions[1]);
    const shared = second.filter((key) => first.has(key)).length;
    expect(shared * 2).toBeLessThanOrEqual(second.length);
  });
});

function threeAnswers(): SolverInput {
  return input({
    dates: dates(8),
    originScoreByDate: flat(40, 8),
    places: [
      candidate('handy', 0.5, flat(66, 8)),
      candidate('a', 1, flat(78, 8)),
      candidate('b', 1.8, [60, 60, 60, 60, 60, 60, 40, 40]),
      candidate('c', 3, flat(85, 8)),
    ],
    params: params({ maxDriveMinutesPerDay: minutesFor(1.25) }),
  });
}

describe('going further', () => {
  it('reaches a far stop by chaining through nearer places', () => {
    const result = solveTrip(threeAnswers());
    const further = ofKind(result, 'go-further') as Suggestion;

    expect(keysOf(ofKind(result, 'best-sun') as Suggestion)).toEqual(['a']);
    expect(keysOf(further)).toEqual(['a', 'b', 'c']);
    expectWellFormed(further, 8, 2);
  });

  it('returns nothing when no far place is reachable at all', () => {
    const result = solveTrip(
      input({
        places: [candidate('near', 1, flat(78, 4)), candidate('unreachable', 5, flat(99, 4))],
        params: params({ maxDriveMinutesPerDay: minutesFor(1.5) }),
      }),
    );

    expect(result.declineReason).toBeNull();
    expect(kindsOf(result)).not.toContain('go-further');
    expect(keysOf(result.suggestions[0])).toEqual(['near']);
  });
});

describe('least driving', () => {
  it('finds a genuinely shorter trip than the sunniest one', () => {
    const result = solveTrip(
      input({
        dates: dates(6),
        originScoreByDate: flat(40, 6),
        places: [candidate('handy', 1, flat(70, 6)), candidate('sunny', 2, flat(85, 6))],
        params: params({ maxDriveMinutesPerDay: minutesFor(2.5) }),
      }),
    );

    const best = ofKind(result, 'best-sun') as Suggestion;
    const least = ofKind(result, 'least-driving') as Suggestion;
    expect(keysOf(best)).toEqual(['sunny']);
    expect(keysOf(least)).toEqual(['handy']);
    expect(least.totalEstimatedMinutes).toBeLessThan(best.totalEstimatedMinutes * 0.61);
    expect(least.avgScore).toBeLessThan(best.avgScore);
  });

  it('counts the leg home against the cap on a loop', () => {
    const result = solveTrip(
      input({
        dates: dates(6),
        originScoreByDate: flat(40, 6),
        places: [candidate('near', 0.3, flat(70, 6)), candidate('mid', 0.9, flat(90, 6))],
        params: params({ maxDriveMinutesPerDay: minutesFor(1), shape: 'loop' }),
      }),
    );

    const best = ofKind(result, 'best-sun') as Suggestion;
    const least = ofKind(result, 'least-driving') as Suggestion;
    expect(keysOf(best)).toEqual(['mid']);
    expect(minutesFor(0.9)).toBeLessThan(best.totalEstimatedMinutes * 0.6);
    expect(keysOf(least)).toEqual(['near']);
    expect(least.totalEstimatedMinutes).toBeCloseTo(2 * minutesFor(0.3), 6);
  });

  it('is dropped when nothing at all fits the tighter cap', () => {
    const result = solveTrip(
      input({
        originScoreByDate: flat(40, 4),
        places: [candidate('only', 1, flat(90, 4))],
      }),
    );

    expect(kindsOf(result)).toEqual(['best-sun']);
  });

  it('is dropped when it just repeats the sunniest trip minus its far half', () => {
    const result = solveTrip(
      input({
        dates: dates(6),
        originScoreByDate: flat(40, 6),
        places: [candidate('alpha', 0.5, flat(70, 6)), candidate('beta', 1.5, flat(92, 6))],
        params: params({ maxDriveMinutesPerDay: minutesFor(1.2) }),
      }),
    );

    expect(kindsOf(result)).toEqual(['best-sun']);
    expect(keysOf(result.suggestions[0])).toEqual(['alpha', 'beta']);
  });
});

describe('the cost of moving', () => {
  it('refuses a one-night detour that only pays a few points', () => {
    const result = solveTrip(
      input({
        dates: dates(6),
        originScoreByDate: flat(40, 6),
        places: [
          candidate('detour', 0.75, [84, 40, 40, 40, 40, 40]),
          candidate('hub', 1.5, flat(80, 6)),
        ],
        params: params({ minNights: 1 }),
      }),
    );

    expect(keysOf(result.suggestions[0])).toEqual(['hub']);
    expect(result.suggestions.every((s) => !keysOf(s).includes('detour'))).toBe(true);
  });

  it('still moves when the second place is a real improvement', () => {
    const result = solveTrip(
      input({
        dates: dates(6),
        originScoreByDate: flat(40, 6),
        places: [
          candidate('wait', 1, [80, 80, 80, 56, 56, 56]),
          candidate('move', 2, [56, 56, 56, 90, 90, 90]),
        ],
        params: params({ maxDriveMinutesPerDay: minutesFor(1.5) }),
      }),
    );

    expect(keysOf(result.suggestions[0])).toEqual(['wait', 'move']);
    expect(result.suggestions[0].stops.map((stop) => stop.nights)).toEqual([3, 3]);
  });
});

describe('must-include stops', () => {
  function pinnable(mustInclude?: string[]): SolverInput {
    return input({
      dates: dates(6),
      originScoreByDate: flat(40, 6),
      places: [candidate('dull', 0.5, flat(62, 6)), candidate('sunny', 1, flat(92, 6))],
      params: params({ mustIncludeKeys: mustInclude }),
    });
  }

  it('visits a required place the search would otherwise pass over', () => {
    const free = solveTrip(pinnable());
    expect(keysOf(ofKind(free, 'best-sun') as Suggestion)).toEqual(['sunny']);

    const pinned = solveTrip(pinnable(['dull']));
    expect(pinned.declineReason).toBeNull();
    expect(pinned.suggestions.length).toBeGreaterThan(0);
    for (const suggestion of pinned.suggestions) {
      expect(keysOf(suggestion)).toContain('dull');
      expectWellFormed(suggestion, 6, 2);
    }
  });

  it('binds every objective, not only the headline one', () => {
    const result = solveTrip({
      ...threeAnswers(),
      params: params({ maxDriveMinutesPerDay: minutesFor(1.25), mustIncludeKeys: ['handy'] }),
    });

    const further = ofKind(result, 'go-further') as Suggestion;
    expect(keysOf(further)).toEqual(['handy', 'a', 'b', 'c']);
    for (const suggestion of result.suggestions) expect(keysOf(suggestion)).toContain('handy');
  });

  it('honours several required places at once', () => {
    const result = solveTrip(
      input({
        dates: dates(8),
        originScoreByDate: flat(40, 8),
        places: [
          candidate('alpha', 0.5, flat(60, 8)),
          candidate('beta', 1, flat(58, 8)),
          candidate('sunny', 1.5, flat(95, 8)),
        ],
        params: params({ mustIncludeKeys: ['beta', 'alpha'] }),
      }),
    );

    expect(result.declineReason).toBeNull();
    for (const suggestion of result.suggestions) {
      expect(keysOf(suggestion)).toEqual(expect.arrayContaining(['alpha', 'beta']));
      expectWellFormed(suggestion, 8, 2);
    }
  });

  it('declines rather than quietly dropping a key the candidate set does not hold', () => {
    const result = solveTrip(
      input({
        places: [candidate('here', 1, flat(90, 4))],
        params: params({ mustIncludeKeys: ['here', 'filtered-out'] }),
      }),
    );

    expect(result.suggestions).toEqual([]);
    expect(result.declineReason).toBe('no-reachable-places');
    expect(result.stayingHomeAvg).toBe(40);
  });

  it('declines rather than dropping a required place it cannot drive to', () => {
    const result = solveTrip(
      input({
        places: [candidate('near', 1, flat(80, 4)), candidate('far', 5, flat(95, 4))],
        params: params({
          maxDriveMinutesPerDay: minutesFor(1.5),
          mustIncludeKeys: ['far'],
        }),
      }),
    );

    expect(result.suggestions).toEqual([]);
    expect(result.declineReason).toBe('no-reachable-places');
  });

  it('declines rather than dropping a required place that never clears the floor', () => {
    const result = solveTrip(
      input({
        places: [
          candidate('grey', 0.5, flat(MIN_AVG_SCORE - 5, 4)),
          candidate('sunny', 1, flat(90, 4)),
        ],
        params: params({ mustIncludeKeys: ['grey'] }),
      }),
    );

    expect(result.suggestions).toEqual([]);
    expect(result.declineReason).toBe('no-reachable-places');
  });

  function cappedField(): SolverPlace[] {
    return Array.from({ length: MUST_INCLUDE_MAX_KEYS + 1 }, (_, i) =>
      candidate(`k${i}`, 0.2 * (i + 1), flat(90, 12)),
    );
  }

  function withPins(places: SolverPlace[], mustIncludeKeys: string[]): SolverInput {
    return input({
      dates: dates(12),
      originScoreByDate: flat(40, 12),
      places,
      params: params({ minNights: 1, mustIncludeKeys }),
    });
  }

  it('honours exactly the cap, and declines one key past it', () => {
    const places = cappedField();
    const keys = places.map((entry) => entry.key);

    const atCap = solveTrip(withPins(places, keys.slice(0, MUST_INCLUDE_MAX_KEYS)));
    expect(atCap.declineReason).toBeNull();
    expect(keysOf(atCap.suggestions[0])).toEqual(
      expect.arrayContaining(keys.slice(0, MUST_INCLUDE_MAX_KEYS)),
    );

    const overCap = solveTrip(withPins(places, keys));
    expect(overCap.suggestions).toEqual([]);
    expect(overCap.declineReason).toBe('no-reachable-places');
  });

  it('counts distinct keys against the cap, not repeats', () => {
    const places = cappedField();
    const repeated = Array.from({ length: MUST_INCLUDE_MAX_KEYS + 4 }, (_, i) =>
      i % 2 === 0 ? 'k0' : 'k1',
    );

    const result = solveTrip(withPins(places, repeated));
    expect(result.declineReason).toBeNull();
    expect(keysOf(result.suggestions[0])).toEqual(expect.arrayContaining(['k0', 'k1']));
  });

  it('drops least-driving when the required stops already blow its budget', () => {
    const result = solveTrip(
      input({
        places: [candidate('close', 0.3, flat(70, 4)), candidate('pinned', 1.5, flat(72, 4))],
        params: params({ mustIncludeKeys: ['pinned'] }),
      }),
    );

    expect(keysOf(result.suggestions[0])).toContain('pinned');
    expect(kindsOf(result)).not.toContain('least-driving');
  });
});

describe('determinism', () => {
  const fixture = input({
    dates: dates(6),
    originScoreByDate: flat(40, 6),
    places: [
      candidate('a', 0.5, [95, 95, 60, 60, 60, 60]),
      candidate('b', 1, [60, 60, 95, 95, 60, 60]),
      candidate('c', 1.5, [60, 60, 60, 60, 95, 95]),
      candidate('d', 2, [70, 70, 70, 70, 70, 70]),
    ],
    params: params({ minNights: 2, maxDriveMinutesPerDay: minutesFor(2.5) }),
  });

  it('produces an identical result on every call', () => {
    expect(solveTrip(fixture)).toEqual(solveTrip(fixture));
  });

  it('holds across all three objectives at once', () => {
    const all = threeAnswers();
    expect(kindsOf(solveTrip(all)).sort()).toEqual(['best-sun', 'go-further', 'least-driving']);
    expect(solveTrip(all)).toEqual(solveTrip(all));
    expect(solveTrip(all)).toEqual(solveTrip(structuredClone(all)));
  });

  it('breaks an exact tie on place key, not on input order', () => {
    const tied = input({
      originScoreByDate: flat(40, 4),
      places: [candidate('zeta', 1, flat(80, 4)), candidate('alpha', -1, flat(80, 4))],
    });

    expect(keysOf(solveTrip(tied).suggestions[0])).toEqual(['alpha']);
    expect(solveTrip(tied)).toEqual(solveTrip(tied));
  });

  it('does not mutate its input', () => {
    const before = JSON.stringify(fixture);
    solveTrip(fixture);
    expect(JSON.stringify(fixture)).toBe(before);
  });

  it('holds with the must-include constraint active', () => {
    const pinned: SolverInput = {
      ...threeAnswers(),
      params: params({ maxDriveMinutesPerDay: minutesFor(1.25), mustIncludeKeys: ['b', 'handy'] }),
    };

    expect(keysOf(solveTrip(pinned).suggestions[0])).toEqual(['handy', 'a', 'b', 'c']);
    expect(solveTrip(pinned)).toEqual(solveTrip(pinned));
    expect(solveTrip(pinned)).toEqual(solveTrip(structuredClone(pinned)));

    const before = JSON.stringify(pinned);
    solveTrip(pinned);
    expect(JSON.stringify(pinned)).toBe(before);
  });

  it('answers identically when nothing is pinned', () => {
    const omitted = threeAnswers();
    const empty: SolverInput = { ...omitted, params: { ...omitted.params, mustIncludeKeys: [] } };
    const undefinedKeys: SolverInput = {
      ...omitted,
      params: { ...omitted.params, mustIncludeKeys: undefined },
    };

    const baseline = JSON.stringify(solveTrip(omitted));
    expect(JSON.stringify(solveTrip(empty))).toBe(baseline);
    expect(JSON.stringify(solveTrip(undefinedKeys))).toBe(baseline);

    const result = solveTrip(omitted);
    expect(
      result.suggestions.map((s) => [
        s.kind,
        keysOf(s).join('>'),
        Number(s.avgScore.toFixed(4)),
        Number(s.totalEstimatedMinutes.toFixed(4)),
      ]),
    ).toEqual([
      ['best-sun', 'a', 78, 108.4151],
      ['least-driving', 'handy', 66, 54.2075],
      ['go-further', 'a>b>c', 77, 325.2452],
    ]);
  });
});
