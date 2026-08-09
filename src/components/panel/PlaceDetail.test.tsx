// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayForecast, Place, ScoredDay, ScoredPlace } from '../../core/types';
import { useAppStore } from '../../state/store';
import { PlaceDetail } from './PlaceDetail';

// Every hook PlaceDetail calls that reaches the network is stubbed, so this
// test never needs a QueryClientProvider or a fetch mock - only the merged
// day strip, the pinned score and the personalised "About" label are under
// test here, not the async sections behind them (those have their own tests).
vi.mock('../../hooks/usePlaceForecast', () => ({
  usePlaceForecast: () => ({ forecast: mockExtendedForecast(), isLoading: false, isError: false }),
}));
vi.mock('../../hooks/usePlaceInsight', () => ({
  usePlaceInsight: () => ({
    consensusByDate: new Map(),
    hoursByDate: new Map(),
    isLoadingConsensus: false,
    isLoadingHours: false,
    isHoursError: false,
  }),
}));
vi.mock('../../hooks/useMarine', () => ({
  useMarine: () => ({ days: null, isLoading: false, isError: false }),
}));
vi.mock('../../hooks/useDriveRoute', () => ({
  useDriveRoute: () => ({ route: null, geometry: null, isLoading: false, isError: false }),
}));
// PlaceDetail reads these two directly now, to build the "About this place"
// disclosure row's collapsed preview from the same data AboutPlace/NearbyPoi
// fetch (identical query keys, shared cache) - stubbed for the same reason
// as the four hooks above.
vi.mock('../../hooks/useDestinationGuide', () => ({
  useDestinationGuide: () => ({ guide: null, isLoading: false }),
}));
vi.mock('../../hooks/useNearbyPoi', () => ({
  useNearbyPoi: () => ({ poi: [], isLoading: false, isError: false }),
}));

afterEach(cleanup);

const initialState = useAppStore.getInitialState();

beforeEach(() => {
  useAppStore.setState(initialState, true);
});

/** Deterministic YYYY-MM-DD, independent of whatever day the test runs on. */
function isoDate(offsetDays: number): string {
  const d = new Date(2026, 5, 1); // 2026-06-01, local time - no DST/UTC edge nearby
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function forecastDay(offsetDays: number): DayForecast {
  return {
    date: isoDate(offsetDays),
    sunshineDuration: 30_000,
    daylightDuration: 50_000,
    cloudCoverMean: 20,
    precipProbMax: 5,
    tempMax: 24,
    tempMin: 14,
    weatherCode: 1,
  };
}

function scoredDay(offsetDays: number, score: number): ScoredDay {
  return { ...forecastDay(offsetDays), score };
}

/** The 16-day forecast usePlaceForecast would have fetched - mocked above. */
function mockExtendedForecast() {
  return {
    days: Array.from({ length: 16 }, (_, i) => forecastDay(i)),
    timezone: 'UTC',
  };
}

const HOME_PLACE: Place = {
  key: 'home',
  kind: 'home',
  name: 'Cádiz',
  country: 'ES',
  lat: 36.53,
  lon: -6.29,
  population: 0,
};

function scoredPlaceFixture(): ScoredPlace {
  const days = Array.from({ length: 7 }, (_, i) => scoredDay(i, 40 + i * 5));
  return {
    place: HOME_PLACE,
    distanceKm: 0,
    days,
    windowDays: days,
    best: days[days.length - 1],
    score: days[days.length - 1].score,
  };
}

describe('PlaceDetail - merged day strip', () => {
  it('renders the "NEXT 16 DAYS" label and the "tap a day" hint (v2 Strip Label Row)', () => {
    render(<PlaceDetail scored={scoredPlaceFixture()} />);
    expect(screen.getByText('Next 16 days')).toBeTruthy();
    expect(screen.getByText('tap a day')).toBeTruthy();
  });

  it('renders one continuous 16-cell strip: 7 tabs plus 9 disabled outlook cells', () => {
    render(<PlaceDetail scored={scoredPlaceFixture()} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(7);

    const tablist = screen.getByRole('tablist', { name: 'Forecast days' });
    const outlookGroup = screen.getByRole('group', { name: 'Extended outlook, lower confidence' });
    const outlookCells = within(outlookGroup).getAllByRole('button');
    expect(outlookCells).toHaveLength(9);
    for (const cell of outlookCells) {
      expect(cell).toHaveProperty('disabled', true);
      expect(tablist.contains(cell)).toBe(false);
    }
  });

  it('keeps only the interactive week selectable - the active tab starts on the best day', () => {
    render(<PlaceDetail scored={scoredPlaceFixture()} />);
    const tabs = screen.getAllByRole('tab');
    const selected = tabs.filter((tab) => tab.getAttribute('aria-selected') === 'true');
    expect(selected).toHaveLength(1);
  });
});

describe('PlaceDetail - detail hero', () => {
  // jsdom ships no IntersectionObserver, so DetailHero never leaves its resting
  // state here - which is exactly the state these assertions are about.
  it('renders the verdict as a bare numeral and band word, not a score tile', () => {
    const scored = scoredPlaceFixture();
    render(<PlaceDetail scored={scored} />);
    const numeral = document.querySelector('.detail-hero-numeral');
    expect(numeral).not.toBeNull();
    expect(numeral!.textContent).toBe(String(Math.round(scored.best.score)));
    expect(document.querySelector('.detail-hero-word')).not.toBeNull();
    // ScoreSeal belongs to Hero Card (node k2IF3z); the detail's verdict is a
    // plain numeral column on the hero wash (node VuawZ).
    expect(document.querySelector('.score-seal')).toBeNull();
  });

  it('states the reason for the selected day, not just its weather word', () => {
    render(<PlaceDetail scored={scoredPlaceFixture()} />);
    const line = document.querySelector('.detail-hero-line');
    expect(line).not.toBeNull();
    expect(line!.textContent).toContain('of sun');
    expect(line!.textContent).toContain('rain');
  });

  it('names the country beside the place name', () => {
    render(<PlaceDetail scored={scoredPlaceFixture()} />);
    expect(document.querySelector('.detail-hero-country')!.textContent).toBe('ES');
  });
});

describe('PlaceDetail - at a glance', () => {
  it('states each stat exactly once - the duplicate grid inside Hour by hour is gone', () => {
    render(<PlaceDetail scored={scoredPlaceFixture()} />);
    expect(document.querySelector('.day-stats-grid')).toBeNull();
    expect(document.querySelectorAll('.glance-grid-wrap')).toHaveLength(1);
    expect(screen.getAllByText('Sunshine')).toHaveLength(1);
  });

  it('pairs the stats into rows, so the divider can span the full width', () => {
    // The fixture carries no apparentTempMax/uvIndexMax/windMax and no sea
    // reading, so only the unconditional pair survives - one row, not one row
    // per stat, and no empty trailing row.
    render(<PlaceDetail scored={scoredPlaceFixture()} />);
    const rows = document.querySelectorAll('.glance-row');
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelectorAll('.stat-pair')).toHaveLength(2);
  });
});

describe('PlaceDetail - personalised About disclosure', () => {
  it('names the place in the "About" section instead of "About this place"', () => {
    render(<PlaceDetail scored={scoredPlaceFixture()} />);
    expect(screen.getByText('About Cádiz')).toBeTruthy();
    expect(screen.queryByText('About this place')).toBeNull();
  });
});
