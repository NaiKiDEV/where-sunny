import { describe, expect, it } from 'vitest';
import type { DateRange } from '../dates/range';
import type { Place } from '../types';
import {
  addToWatchlist,
  createWatchEntry,
  hasEnteredHorizon,
  isPastWatch,
  isWatchEntry,
  MAX_WATCHLIST,
  prunePastWatches,
  removeFromWatchlist,
  sanitizeWatchlist,
  sortWatchlist,
  watchEntryId,
  watchesInHorizon,
  type WatchEntry,
} from './watchlist';

const TODAY = '2026-08-01';
const CREATED = '2026-07-20T09:00:00.000Z';

function place(key: string, name = key, country = 'PT'): Place {
  return { key, kind: 'city', name, country, lat: 37.02, lon: -7.93, population: 60000 };
}

function entry(key: string, range: DateRange, name = key): WatchEntry {
  const built = createWatchEntry(place(key, name), range, CREATED);
  if (!built) throw new Error(`bad fixture range for ${key}`);
  return built;
}

const FARO_AUG = entry('c1', { start: '2026-08-10', end: '2026-08-24' }, 'Faro');

describe('createWatchEntry', () => {
  it('carries a denormalized place snapshot, not just a key', () => {
    expect(FARO_AUG.place.name).toBe('Faro');
    expect(FARO_AUG.place.lat).toBeCloseTo(37.02);
    expect(FARO_AUG.place.country).toBe('PT');
  });

  it('derives a deterministic id from place and span', () => {
    expect(FARO_AUG.id).toBe('c1|2026-08-10|2026-08-24');
    expect(watchEntryId('c1', { start: '2026-08-10', end: '2026-08-24' })).toBe(FARO_AUG.id);
  });

  it('normalizes a reversed span before storing it', () => {
    const built = createWatchEntry(place('c2'), { start: '2026-08-24', end: '2026-08-10' }, CREATED);
    expect(built?.range).toEqual({ start: '2026-08-10', end: '2026-08-24' });
  });

  it('accepts a single-day span', () => {
    const built = createWatchEntry(place('c3'), { start: '2026-08-10', end: '2026-08-10' }, CREATED);
    expect(built?.range).toEqual({ start: '2026-08-10', end: '2026-08-10' });
  });

  it('returns null for an impossible span', () => {
    expect(createWatchEntry(place('c4'), { start: '2026-02-30', end: '2026-03-02' }, CREATED)).toBeNull();
  });
});

describe('isWatchEntry', () => {
  it('accepts a well-formed entry', () => {
    expect(isWatchEntry(FARO_AUG)).toBe(true);
  });

  it('rejects malformed shapes', () => {
    expect(isWatchEntry(null)).toBe(false);
    expect(isWatchEntry('c1')).toBe(false);
    expect(isWatchEntry({})).toBe(false);
    expect(isWatchEntry({ ...FARO_AUG, place: undefined })).toBe(false);
    expect(isWatchEntry({ ...FARO_AUG, range: undefined })).toBe(false);
    expect(isWatchEntry({ ...FARO_AUG, range: { start: 'x', end: 'y' } })).toBe(false);
    expect(isWatchEntry({ ...FARO_AUG, createdAt: 42 })).toBe(false);
  });
});

describe('hasEnteredHorizon', () => {
  it('is false while the span is still beyond the 16-day horizon', () => {
    expect(hasEnteredHorizon(FARO_AUG, '2026-07-20')).toBe(false);
  });

  it('flips true on the day the span reaches the horizon', () => {
    // 10 Aug is exactly 16 days out from 26 Jul, so that is the first day it lands.
    expect(hasEnteredHorizon(FARO_AUG, '2026-07-25')).toBe(false);
    expect(hasEnteredHorizon(FARO_AUG, '2026-07-26')).toBe(true);
  });

  it('stays true once the span is under way', () => {
    expect(hasEnteredHorizon(FARO_AUG, '2026-08-15')).toBe(true);
  });

  it('is false again once the span is over', () => {
    expect(hasEnteredHorizon(FARO_AUG, '2026-08-25')).toBe(false);
  });

  it('honours a custom horizon', () => {
    expect(hasEnteredHorizon(FARO_AUG, '2026-08-01', 7)).toBe(false);
    expect(hasEnteredHorizon(FARO_AUG, '2026-08-01', 16)).toBe(true);
  });
});

describe('isPastWatch', () => {
  it('is false on the final day of the span', () => {
    expect(isPastWatch(FARO_AUG, '2026-08-24')).toBe(false);
  });

  it('is true the morning after', () => {
    expect(isPastWatch(FARO_AUG, '2026-08-25')).toBe(true);
  });

  it('handles a span that ended across a year boundary', () => {
    const nye = entry('c9', { start: '2026-12-28', end: '2027-01-02' });
    expect(isPastWatch(nye, '2027-01-02')).toBe(false);
    expect(isPastWatch(nye, '2027-01-03')).toBe(true);
  });
});

describe('sortWatchlist', () => {
  it('orders chronologically by start date', () => {
    const list = [
      entry('c3', { start: '2026-09-01', end: '2026-09-05' }),
      entry('c1', { start: '2026-08-10', end: '2026-08-24' }),
      entry('c2', { start: '2026-08-20', end: '2026-08-22' }),
    ];
    expect(sortWatchlist(list).map((e) => e.place.key)).toEqual(['c1', 'c2', 'c3']);
  });

  it('breaks ties on place name', () => {
    const span = { start: '2026-08-10', end: '2026-08-12' };
    const list = [entry('c2', span, 'Zadar'), entry('c1', span, 'Almeria')];
    expect(sortWatchlist(list).map((e) => e.place.name)).toEqual(['Almeria', 'Zadar']);
  });

  it('does not mutate the input array', () => {
    const list = [
      entry('c3', { start: '2026-09-01', end: '2026-09-05' }),
      entry('c1', { start: '2026-08-10', end: '2026-08-24' }),
    ];
    sortWatchlist(list);
    expect(list.map((e) => e.place.key)).toEqual(['c3', 'c1']);
  });
});

/** addToWatchlist returns null to mean "declined"; unwrap for chained fixtures. */
function add(list: WatchEntry[], e: WatchEntry, todayIso = TODAY): WatchEntry[] {
  return addToWatchlist(list, e, todayIso) ?? list;
}

describe('addToWatchlist', () => {
  it('adds an entry and keeps the list chronological', () => {
    const later = entry('c2', { start: '2026-09-01', end: '2026-09-05' });
    const list = add(add([], later), FARO_AUG);
    expect(list.map((e) => e.place.key)).toEqual(['c1', 'c2']);
  });

  it('declines an exact duplicate place+span with null', () => {
    const once = add([], FARO_AUG);
    expect(addToWatchlist(once, FARO_AUG, TODAY)).toBeNull();
  });

  it('allows the same place for a different span', () => {
    const sept = entry('c1', { start: '2026-09-10', end: '2026-09-14' }, 'Faro');
    const list = add(add([], FARO_AUG), sept);
    expect(list).toHaveLength(2);
  });

  it('drops finished spans before testing the cap, so the list unblocks itself', () => {
    const past = Array.from({ length: MAX_WATCHLIST }, (_, i) =>
      entry(`old${i}`, { start: '2026-07-01', end: '2026-07-05' }),
    );
    expect(addToWatchlist(past, FARO_AUG, TODAY)).toEqual([FARO_AUG]);
  });

  it('declines with null once the cap of live entries is reached', () => {
    let list: WatchEntry[] = [];
    for (let i = 0; i < MAX_WATCHLIST; i++) {
      list = add(list, entry(`c${i}`, { start: '2026-09-01', end: '2026-09-05' }));
    }
    expect(list).toHaveLength(MAX_WATCHLIST);
    expect(addToWatchlist(list, FARO_AUG, TODAY)).toBeNull();
  });

  it('matches the MAX_PINS precedent for a curated collection', () => {
    expect(MAX_WATCHLIST).toBe(12);
  });

  it('does not mutate the input array', () => {
    const list: WatchEntry[] = [];
    addToWatchlist(list, FARO_AUG, TODAY);
    expect(list).toHaveLength(0);
  });
});

describe('removeFromWatchlist', () => {
  it('removes by id and leaves the rest', () => {
    const other = entry('c2', { start: '2026-09-01', end: '2026-09-05' });
    const list = [FARO_AUG, other];
    expect(removeFromWatchlist(list, FARO_AUG.id)).toEqual([other]);
  });

  it('is a no-op for an unknown id', () => {
    expect(removeFromWatchlist([FARO_AUG], 'nope')).toEqual([FARO_AUG]);
  });
});

describe('prunePastWatches', () => {
  it('drops finished spans and keeps live ones', () => {
    const past = entry('c2', { start: '2026-07-01', end: '2026-07-05' });
    expect(prunePastWatches([past, FARO_AUG], TODAY)).toEqual([FARO_AUG]);
  });

  it('keeps a span that is still running', () => {
    expect(prunePastWatches([FARO_AUG], '2026-08-20')).toEqual([FARO_AUG]);
  });

  it('keeps a span still beyond the horizon', () => {
    const distant = entry('c2', { start: '2027-06-01', end: '2027-06-10' });
    expect(prunePastWatches([distant], TODAY)).toEqual([distant]);
  });
});

describe('watchesInHorizon', () => {
  it('surfaces only the spans that have come into forecast reach', () => {
    const distant = entry('c2', { start: '2027-06-01', end: '2027-06-10' });
    const past = entry('c3', { start: '2026-07-01', end: '2026-07-05' });
    expect(watchesInHorizon([distant, past, FARO_AUG], TODAY).map((e) => e.id)).toEqual([
      FARO_AUG.id,
    ]);
  });

  it('is empty before anything is in reach', () => {
    expect(watchesInHorizon([FARO_AUG], '2026-07-01')).toEqual([]);
  });
});

describe('sanitizeWatchlist', () => {
  it('passes a clean list through', () => {
    expect(sanitizeWatchlist([FARO_AUG])).toEqual([FARO_AUG]);
  });

  it('tolerates a rehydrated blob with no watchlist key at all', () => {
    expect(sanitizeWatchlist(undefined)).toEqual([]);
    expect(sanitizeWatchlist(null)).toEqual([]);
    expect(sanitizeWatchlist('nonsense')).toEqual([]);
    expect(sanitizeWatchlist({})).toEqual([]);
  });

  it('scrubs a banned country by name, the same way pins and trips are', () => {
    const minsk = entry('c8', { start: '2026-08-10', end: '2026-08-14' }, 'Minsk');
    const banned = { ...minsk, place: { ...minsk.place, country: 'Belarus' } };
    expect(sanitizeWatchlist([banned, FARO_AUG])).toEqual([FARO_AUG]);
  });

  it('scrubs a banned country by alpha-2 code, as bundled cities carry it', () => {
    const sochi = entry('c7', { start: '2026-08-10', end: '2026-08-14' }, 'Sochi');
    const banned = { ...sochi, place: { ...sochi.place, country: 'RU' } };
    expect(sanitizeWatchlist([banned])).toEqual([]);
  });

  it('scrubs a banned country by alias', () => {
    const moscow = entry('c6', { start: '2026-08-10', end: '2026-08-14' }, 'Moscow');
    const banned = { ...moscow, place: { ...moscow.place, country: 'Russian Federation' } };
    expect(sanitizeWatchlist([banned])).toEqual([]);
  });

  it('drops malformed entries rather than throwing', () => {
    expect(sanitizeWatchlist([null, 42, {}, FARO_AUG, { id: 'x' }])).toEqual([FARO_AUG]);
  });

  it('repairs a reversed span that somehow reached storage', () => {
    const reversed = { ...FARO_AUG, range: { start: '2026-08-24', end: '2026-08-10' } };
    expect(sanitizeWatchlist([reversed])[0].range).toEqual({
      start: '2026-08-10',
      end: '2026-08-24',
    });
  });
});
