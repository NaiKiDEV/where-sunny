import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * zustand's persist middleware reads `window.localStorage` while the store
 * module is being evaluated, so the fake has to exist before the import below
 * runs - hence vi.hoisted, which runs ahead of every import in this file.
 * Without it persist silently disables itself and `useAppStore.persist` is
 * undefined, so the rehydration cases could not be tested at all.
 */
const saved = vi.hoisted(() => {
  const items = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => {
        items.set(key, value);
      },
      removeItem: (key: string) => {
        items.delete(key);
      },
    },
  };
  return items;
});

import { horizonStatus } from '../core/dates/horizon';
import { resolveTravelRange } from '../core/dates/presets';
import type { DateRange } from '../core/dates/range';
import { windowRange } from '../core/scoring/window';
import type { Suggestion } from '../core/trip/solver';
import type { Trip } from '../core/trip/trip';
import type { Place } from '../core/types';
import { useAppStore } from './store';

const STORAGE_KEY = 'where-sunny-state';

// 2026-07-10 is a Friday; the day after and a week after are what a saved
// rolling window has to survive.
const FRIDAY = new Date(2026, 6, 10, 9, 0);
const SATURDAY = new Date(2026, 6, 11, 9, 0);
const FRIDAY_ISO = '2026-07-10';
const SATURDAY_ISO = '2026-07-11';
const NEXT_FRIDAY_ISO = '2026-07-17';

const LISBON: Place = {
  key: 'c1',
  kind: 'city',
  name: 'Lisbon',
  country: 'PT',
  lat: 38.72,
  lon: -9.13,
  population: 545_000,
};

const PORTO: Place = {
  key: 'c2',
  kind: 'city',
  name: 'Porto',
  country: 'PT',
  lat: 41.15,
  lon: -8.61,
  population: 231_000,
};

/** A solver suggestion carrying just the fields acceptSuggestion reads. */
function suggestionOf(places: Place[]): Suggestion {
  return {
    kind: 'best-sun',
    stops: places.map((place, i) => ({
      placeKey: place.key,
      place,
      day: i + 1,
      nights: 1,
      avgScore: 80,
      estimatedMinutes: 60,
      estimatedKm: 80,
    })),
    avgScore: 80,
    totalEstimatedMinutes: 60,
    totalEstimatedKm: 80,
    vsStayingHome: 10,
  };
}

const INITIAL = useAppStore.getInitialState();

/** Write a v1 blob straight into storage, as a previous session would have. */
function seedSavedState(state: Record<string, unknown>): void {
  saved.set(STORAGE_KEY, JSON.stringify({ state, version: 1 }));
}

/** The effective span for the current store state, evaluated on a given day. */
function resolvedOn(now: Date): DateRange {
  const { dateRange, timeWindow } = useAppStore.getState();
  return resolveTravelRange(dateRange, timeWindow, now);
}

beforeEach(() => {
  saved.clear();
  useAppStore.setState(INITIAL, true);
});

describe('setTimeWindow', () => {
  it('leaves the range unset so the preset stays rolling', () => {
    useAppStore.getState().setTimeWindow('week');

    expect(useAppStore.getState()).toMatchObject({ timeWindow: 'week', dateRange: null });
  });

  it('resolves to a different span the next day - the saved-yesterday bug', () => {
    useAppStore.getState().setTimeWindow('week');

    expect(resolvedOn(FRIDAY)).toEqual({ start: FRIDAY_ISO, end: '2026-07-16' });
    expect(resolvedOn(SATURDAY)).toEqual({ start: SATURDAY_ISO, end: '2026-07-17' });
  });

  it('stays fully forecastable on later days, where a frozen span would not', () => {
    useAppStore.getState().setTimeWindow('week');

    expect(horizonStatus(resolvedOn(SATURDAY), SATURDAY_ISO)).toBe('within');
    // What the old preset shortcut wrote instead: Friday's concrete week, which
    // reads as partly covered a day later and gone entirely a week later.
    const frozen = windowRange('week', FRIDAY);
    expect(horizonStatus(frozen, SATURDAY_ISO)).toBe('partial');
    expect(horizonStatus(frozen, NEXT_FRIDAY_ISO)).toBe('past');
  });

  it('rolls every preset forward, not just the week', () => {
    for (const id of ['today', 'tomorrow', 'weekend', 'week'] as const) {
      useAppStore.getState().setTimeWindow(id);
      expect(resolvedOn(FRIDAY)).toEqual(windowRange(id, FRIDAY));
      expect(resolvedOn(SATURDAY)).toEqual(windowRange(id, SATURDAY));
    }
  });

  it('gives explicit dates a way back to a rolling preset', () => {
    useAppStore.getState().setDateRange({ start: '2026-08-10', end: '2026-08-12' });
    useAppStore.getState().setTimeWindow('weekend');

    expect(useAppStore.getState()).toMatchObject({ timeWindow: 'weekend', dateRange: null });
    expect(resolvedOn(FRIDAY)).toEqual(windowRange('weekend', FRIDAY));
  });

  it('drops the open detail, as every span change does', () => {
    useAppStore.setState({ selectedPlaceKey: 'c1' });
    useAppStore.getState().setTimeWindow('today');

    expect(useAppStore.getState().selectedPlaceKey).toBeNull();
  });
});

describe('setDateRange', () => {
  it('freezes an explicit span across days', () => {
    const picked = { start: '2026-08-10', end: '2026-08-12' };
    useAppStore.getState().setDateRange(picked);

    expect(resolvedOn(FRIDAY)).toEqual(picked);
    expect(resolvedOn(SATURDAY)).toEqual(picked);
  });

  it('leaves the rolling window alone when the span happens to equal a preset', () => {
    useAppStore.getState().setTimeWindow('today');
    useAppStore.getState().setDateRange(windowRange('week', FRIDAY));

    // The window the user last chose to come back to survives, and the frozen
    // span keeps winning while it is set.
    expect(useAppStore.getState().timeWindow).toBe('today');
    expect(resolvedOn(SATURDAY)).toEqual(windowRange('week', FRIDAY));
  });

  it('swaps a reversed span', () => {
    useAppStore.getState().setDateRange({ start: '2026-08-24', end: '2026-08-10' });

    expect(useAppStore.getState().dateRange).toEqual({ start: '2026-08-10', end: '2026-08-24' });
  });

  it('ignores an unparseable span rather than unsetting the current one', () => {
    useAppStore.getState().setDateRange({ start: '2026-08-10', end: '2026-08-12' });
    useAppStore.getState().setDateRange({ start: 'nope', end: '2026-08-12' } as DateRange);

    expect(useAppStore.getState().dateRange).toEqual({ start: '2026-08-10', end: '2026-08-12' });
  });
});

describe('clearDateRange', () => {
  it('hands the span back to the rolling preset', () => {
    useAppStore.getState().setTimeWindow('tomorrow');
    useAppStore.getState().setDateRange({ start: '2026-08-10', end: '2026-08-12' });
    useAppStore.getState().clearDateRange();

    expect(useAppStore.getState().dateRange).toBeNull();
    expect(resolvedOn(FRIDAY)).toEqual(windowRange('tomorrow', FRIDAY));
  });
});

describe('rehydration', () => {
  it('keeps a span an older build froze from a preset, and lets one tap undo it', async () => {
    const frozen = windowRange('week', FRIDAY);
    seedSavedState({ timeWindow: 'week', dateRange: frozen, pinned: [LISBON] });
    await useAppStore.persist.rehydrate();

    // It rehydrates as what it is now indistinguishable from: an explicit span.
    expect(useAppStore.getState().dateRange).toEqual(frozen);
    expect(useAppStore.getState().pinned).toEqual([LISBON]);

    useAppStore.getState().setTimeWindow('week');
    expect(useAppStore.getState().dateRange).toBeNull();
    expect(resolvedOn(SATURDAY)).toEqual(windowRange('week', SATURDAY));
  });

  it('reads a blob saved with no range at all as rolling', async () => {
    seedSavedState({ timeWindow: 'weekend', pinned: [] });
    await useAppStore.persist.rehydrate();

    expect(useAppStore.getState()).toMatchObject({ timeWindow: 'weekend', dateRange: null });
  });

  it('drops a corrupt saved range instead of carrying it into the app', async () => {
    seedSavedState({ dateRange: { start: '2026-02-30', end: 'later' } });
    await useAppStore.persist.rehydrate();

    expect(useAppStore.getState().dateRange).toBeNull();
  });

  it('keeps saved trips and pins across a rehydrate', async () => {
    const trip = {
      id: 't1',
      name: 'Coast run',
      stops: [{ placeKey: LISBON.key, place: LISBON, day: 1 }],
      createdAt: '2026-07-01T00:00:00.000Z',
    };
    seedSavedState({ trips: [trip], activeTripId: 't1', pinned: [LISBON] });
    await useAppStore.persist.rehydrate();

    expect(useAppStore.getState().trips).toEqual([trip]);
    expect(useAppStore.getState().pinned).toEqual([LISBON]);
  });

  it('fills the seed trip in place instead of leaving the user an empty original', () => {
    const trip: Trip = {
      id: 't1',
      name: 'Coast run',
      stops: [{ placeKey: LISBON.key, place: LISBON, day: 1 }],
      createdAt: '2026-07-01T00:00:00.000Z',
    };
    useAppStore.setState({ trips: [trip], activeTripId: 't1', suggestSeedTripId: 't1' });

    useAppStore.getState().acceptSuggestion(suggestionOf([LISBON, PORTO]), 'Suggested');

    const { trips, activeTripId, suggestOpen } = useAppStore.getState();
    expect(trips).toHaveLength(1);
    expect(trips[0].id).toBe('t1');
    // The trip keeps its own name - filling it out is not renaming it.
    expect(trips[0].name).toBe('Coast run');
    expect(trips[0].stops.map((s) => s.placeKey)).toEqual([LISBON.key, PORTO.key]);
    expect(activeTripId).toBe('t1');
    expect(suggestOpen).toBe(false);
  });

  it('creates a new trip when there is no seed to fill', () => {
    useAppStore.setState({ trips: [], activeTripId: null, suggestSeedTripId: null });

    useAppStore.getState().acceptSuggestion(suggestionOf([PORTO]), 'Suggested - 1-7 Aug');

    const { trips } = useAppStore.getState();
    expect(trips).toHaveLength(1);
    expect(trips[0].name).toBe('Suggested - 1-7 Aug');
    expect(trips[0].stops.map((s) => s.placeKey)).toEqual([PORTO.key]);
  });

  it('never writes back over a hand-built stop the suggestion dropped', () => {
    // Reachable when the trip holds more stops than the solver will pin, so the
    // solve is unconstrained and need not include them. Overwriting there would
    // silently discard places the user chose.
    const trip: Trip = {
      id: 't1',
      name: 'Coast run',
      stops: [{ placeKey: LISBON.key, place: LISBON, day: 1 }],
      createdAt: '2026-07-01T00:00:00.000Z',
    };
    useAppStore.setState({ trips: [trip], activeTripId: 't1', suggestSeedTripId: 't1' });

    useAppStore.getState().acceptSuggestion(suggestionOf([PORTO]), 'Suggested');

    const { trips } = useAppStore.getState();
    expect(trips).toHaveLength(2);
    expect(trips[0].stops.map((s) => s.placeKey)).toEqual([LISBON.key]);
    expect(trips[1].stops.map((s) => s.placeKey)).toEqual([PORTO.key]);
  });

  it('stays on persist version 1 with no migrate - a bump would wipe saved state', () => {
    // With no `migrate`, zustand hands merge() an undefined blob on a version
    // mismatch, so the store resets to defaults and overwrites the user's real
    // trips and pins on the next write. Making `dateRange` mean "rolling" only
    // ever removes a persisted value, which needs no migration.
    expect(useAppStore.persist.getOptions().version).toBe(1);
    expect(useAppStore.persist.getOptions().migrate).toBeUndefined();
  });
});
