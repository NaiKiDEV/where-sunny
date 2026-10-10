import { describe, expect, it } from 'vitest';
import type { Trip, TripStop } from '../../core/trip/trip';
import type { Place, ScoredDay } from '../../core/types';
import type { StopInsight } from '../../hooks/useTripPlan';
import {
  dayAvgScore,
  driveChain,
  driveLegsByStopKey,
  isBeyondHorizon,
  itineraryHeaderMeta,
  legKmByStopKey,
  populatedDays,
  stayUrlsByStopKey,
  stopCardInfo,
  stopCountLabel,
  totalLegKm,
  tripDateRangeText,
  tripDayDate,
} from './tripItineraryModel';

function stop(key: string, lat: number, lon: number, day?: number): TripStop {
  const place: Place = { key, kind: 'city', name: key, country: 'Portugal', population: 0, lat, lon };
  return { placeKey: key, place, day };
}

function scoredDay(date: string, score: number): ScoredDay {
  return { date, score, sunshineDuration: 9 * 3600, tempMax: 21 } as ScoredDay;
}

function insight(overrides: Partial<StopInsight['plan']> = {}, extra: Partial<StopInsight> = {}) {
  return {
    plan: {
      placeKey: 'a',
      dayIndex: 0,
      assignedDate: '2026-06-01',
      forecast: scoredDay('2026-06-01', 60),
      best: scoredDay('2026-06-01', 60),
      beyondHorizon: false,
      ...overrides,
    },
    ...extra,
  } as StopInsight;
}

const DATES = ['2026-06-01', '2026-06-02', '2026-06-03'];

describe('dayAvgScore', () => {
  it('averages the forecast scores of in-horizon stops, rounded', () => {
    const stops = [stop('a', 0, 0), stop('b', 0, 0), stop('c', 0, 0)];
    const byKey = new Map<string, StopInsight>([
      ['a', insight({ forecast: scoredDay('2026-06-01', 60) })],
      ['b', insight({ forecast: scoredDay('2026-06-01', 71) })],
      ['c', insight({ forecast: scoredDay('2026-06-01', 10), beyondHorizon: true })],
    ]);
    expect(dayAvgScore(stops, byKey)).toBe(66);
  });

  it('returns null when nothing has a usable forecast', () => {
    expect(dayAvgScore([stop('a', 0, 0)], new Map())).toBeNull();
    expect(
      dayAvgScore([stop('a', 0, 0)], new Map([['a', insight({ forecast: null })]])),
    ).toBeNull();
  });
});

describe('stopCardInfo', () => {
  it('reports no forecast without an insight or beyond the horizon', () => {
    const empty = { meta: 'No forecast yet', score: 0, betterElsewhere: false };
    expect(stopCardInfo(undefined, 'c')).toEqual(empty);
    expect(stopCardInfo(insight({ beyondHorizon: true }), 'c')).toEqual(empty);
    expect(stopCardInfo(insight({ forecast: null }), 'c')).toEqual(empty);
  });

  it('joins sun, temperature, sunset and sea temperature', () => {
    const info = stopCardInfo(insight({}, { sunset: '21:05', seaTempC: 18.4 }), 'c');
    expect(info.meta).toBe('9.0h sun · 21°C · sets 21:05 · sea 18°C');
    expect(info.score).toBe(60);
  });

  it('flags a clearly better day elsewhere only at the margin', () => {
    const better = (score: number) =>
      stopCardInfo(insight({ best: scoredDay('2026-06-02', score) }), 'c').betterElsewhere;
    expect(better(72)).toBe(true);
    expect(better(71)).toBe(false);
  });

  it('does not flag the assigned day as better than itself', () => {
    expect(
      stopCardInfo(insight({ best: scoredDay('2026-06-01', 99) }), 'c').betterElsewhere,
    ).toBe(false);
  });
});

describe('stopCountLabel', () => {
  it('pluralises', () => {
    expect(stopCountLabel(1)).toBe('1 stop');
    expect(stopCountLabel(0)).toBe('0 stops');
    expect(stopCountLabel(3)).toBe('3 stops');
  });
});

describe('trip day dates', () => {
  it('offsets from the first forecast date', () => {
    expect(tripDayDate(DATES, 1)).toBe('2026-06-01');
    expect(tripDayDate(DATES, 3)).toBe('2026-06-03');
    expect(tripDayDate(DATES, 5)).toBe('2026-06-05');
  });

  it('is empty when there are no dates', () => {
    expect(tripDayDate([], 1)).toBe('');
  });

  it('flags days past the forecast horizon only when dates exist', () => {
    expect(isBeyondHorizon(DATES, 3)).toBe(false);
    expect(isBeyondHorizon(DATES, 4)).toBe(true);
    expect(isBeyondHorizon([], 4)).toBe(false);
  });

  it('builds a date range text only when there are days and dates', () => {
    expect(tripDateRangeText([], 2)).toBeNull();
    expect(tripDateRangeText(DATES, 0)).toBeNull();
    expect(tripDateRangeText(DATES, 3)).toContain('1-3');
  });
});

describe('itineraryHeaderMeta', () => {
  const base: Trip = { id: 't', name: 'Trip', stops: [], createdAt: '' };

  it('is empty for a bare trip', () => {
    expect(itineraryHeaderMeta(base, null, false)).toBe('');
  });

  it('joins origin, dates, stop count and the planning marker', () => {
    const trip: Trip = {
      ...base,
      origin: { lat: 0, lon: 0, label: 'Lisbon' },
      stops: [stop('a', 0, 0), stop('b', 1, 1)],
    };
    expect(itineraryHeaderMeta(trip, '1-3 Jun', true)).toBe(
      'From Lisbon · 1-3 Jun · 2 stops · planning...',
    );
  });
});

describe('populatedDays', () => {
  it('keeps only days that hold a stop', () => {
    const ordered = [stop('a', 0, 0, 1), stop('b', 0, 0, 3)];
    expect(populatedDays(ordered, 4)).toEqual([1, 3]);
  });

  it('treats a stop without a day as day 1', () => {
    expect(populatedDays([stop('a', 0, 0)], 2)).toEqual([1]);
  });
});

describe('legKmByStopKey and totalLegKm', () => {
  const ordered = [stop('a', 0, 0), stop('b', 0, 1), stop('c', 0, 3)];

  it('has no first leg without an origin and chains stop to stop after that', () => {
    const legs = legKmByStopKey(undefined, ordered);
    expect(legs.get('a')).toBeNull();
    expect(legs.get('b')).toBeGreaterThan(100);
    expect(legs.get('c')).toBeGreaterThan(legs.get('b') as number);
  });

  it('measures the first leg from the origin when there is one', () => {
    const legs = legKmByStopKey({ lat: 0, lon: -1 }, ordered);
    expect(legs.get('a')).toBeGreaterThan(100);
  });

  it('sums legs, counting a missing leg as zero', () => {
    const legs = new Map<string, number | null>([
      ['a', null],
      ['b', 10],
      ['c', 5],
    ]);
    expect(totalLegKm(legs, ordered)).toBe(15);
  });
});

describe('driveChain', () => {
  const ordered = [stop('a', 1, 2), stop('b', 3, 4)];

  it('is just the stops without an origin', () => {
    expect(driveChain(undefined, ordered)).toEqual([
      { lat: 1, lon: 2 },
      { lat: 3, lon: 4 },
    ]);
  });

  it('starts at the origin, dropping its label', () => {
    expect(driveChain({ lat: 9, lon: 8 }, ordered)[0]).toEqual({ lat: 9, lon: 8 });
    expect(driveChain({ lat: 9, lon: 8 }, ordered)).toHaveLength(3);
  });
});

describe('driveLegsByStopKey', () => {
  const ordered = [stop('a', 0, 0), stop('b', 0, 1)];
  const legs = [
    { minutes: 10, km: 5 },
    { minutes: 20, km: 9 },
  ];

  it('maps leg i to stop i when the chain starts at an origin', () => {
    const byKey = driveLegsByStopKey(legs, true, ordered);
    expect(byKey.get('a')).toEqual(legs[0]);
    expect(byKey.get('b')).toEqual(legs[1]);
  });

  it('maps leg i to stop i + 1 when the chain starts at the first stop', () => {
    const byKey = driveLegsByStopKey([legs[0]], false, ordered);
    expect(byKey.has('a')).toBe(false);
    expect(byKey.get('b')).toEqual(legs[0]);
  });

  it('is empty without a route', () => {
    expect(driveLegsByStopKey(undefined, true, ordered).size).toBe(0);
  });
});

describe('stayUrlsByStopKey', () => {
  it('skips stops when there are no dates', () => {
    expect(stayUrlsByStopKey([stop('a', 0, 0, 1)], [], 'EUR').size).toBe(0);
  });

  it('checks out on the next later day, or the day after for the last stop', () => {
    const ordered = [stop('a', 0, 0, 1), stop('b', 0, 0, 3)];
    const urls = stayUrlsByStopKey(ordered, DATES, 'EUR');
    const params = (key: string) => new URL(urls.get(key) as string).searchParams;
    expect(params('a').get('checkin')).toBe('2026-06-01');
    expect(params('a').get('checkout')).toBe('2026-06-03');
    expect(params('b').get('checkin')).toBe('2026-06-03');
    expect(params('b').get('checkout')).toBe('2026-06-04');
    expect(params('a').get('selected_currency')).toBe('EUR');
  });
});
