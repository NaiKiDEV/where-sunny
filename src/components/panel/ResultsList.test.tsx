// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Origin, Place, ScoredDay, ScoredPlace } from '../../core/types';
import { toLocalIsoDate } from '../../core/scoring/window';
import { formatWeekendDate } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { ResultsList } from './ResultsList';

afterEach(cleanup);

const initial = useAppStore.getInitialState();

beforeEach(() => {
  useAppStore.setState(initial, true);
});

const ORIGIN: Origin = { lat: 54.68, lon: 25.27, label: 'Vilnius' };

function day(overrides: Partial<ScoredDay> = {}): ScoredDay {
  return {
    date: '2026-08-10',
    sunshineDuration: 30000,
    daylightDuration: 50000,
    cloudCoverMean: 10,
    precipProbMax: 0,
    tempMax: 24,
    tempMin: 14,
    weatherCode: 0,
    score: 60,
    ...overrides,
  };
}

function place(key: string, name: string): Place {
  return {
    key,
    kind: 'city',
    name,
    country: 'Lithuania',
    countryCode: 'LT',
    population: 500000,
    lat: 54.7,
    lon: 25.3,
  };
}

function scoredPlace(key: string, name: string, score: number, distanceKm = 12): ScoredPlace {
  const d = day({ score });
  return { place: place(key, name), distanceKm, days: [d], windowDays: [d], best: d, score };
}

interface ListOverrides {
  results?: ScoredPlace[];
  pinnedScored?: ScoredPlace[];
  home?: ScoredPlace | null;
  isExpanded?: boolean;
}

// ResultsList always renders WatchlistNote, which calls useQuery even while
// its own early-return keeps the request disabled - a QueryClientProvider is
// required regardless (mirrors ResultsPanel.test.tsx's own wrapper).
function renderList(overrides: ListOverrides = {}) {
  const results = overrides.results ?? [scoredPlace('c1', 'Trakai', 78)];
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <ResultsList
        results={results}
        pinnedScored={overrides.pinnedScored ?? []}
        home={overrides.home ?? null}
        isLoading={false}
        error={null}
        onOpenRanking={() => {}}
        isExpanded={overrides.isExpanded ?? false}
      />
    </QueryClientProvider>,
  );
}

describe('ResultsList - Explore header', () => {
  it('titles the header with the active travel date', () => {
    useAppStore.setState({ origin: ORIGIN });
    renderList();

    const todayIso = toLocalIsoDate(new Date());
    expect(document.querySelector('.screen-header-title')?.textContent).toBe(
      formatWeekendDate(todayIso),
    );
  });

  it('shows the result count in the meta slot at rest, with no kicker or action', () => {
    useAppStore.setState({ origin: ORIGIN });
    renderList({
      results: [scoredPlace('c1', 'Trakai', 78), scoredPlace('c2', 'Zarasai', 70)],
      isExpanded: false,
    });

    expect(document.querySelector('.screen-header-meta')?.textContent).toBe('2 places');
    expect(document.querySelector('.screen-header-kicker')).toBeNull();
    expect(document.querySelector('.screen-header-action')).toBeNull();
  });

  it('uses singular "place" for a single result', () => {
    useAppStore.setState({ origin: ORIGIN });
    renderList({ results: [scoredPlace('c1', 'Trakai', 78)], isExpanded: false });

    expect(document.querySelector('.screen-header-meta')?.textContent).toBe('1 place');
  });

  it('restates tier and origin with a "Change" action once the sheet is expanded, and drops the meta count', () => {
    useAppStore.setState({ origin: ORIGIN, tier: 'day', unitSystem: 'metric' });
    renderList({ isExpanded: true });

    expect(document.querySelector('.screen-header-kicker')?.textContent).toBe(
      'Within 300 km of Vilnius',
    );
    expect(document.querySelector('.screen-header-meta')).toBeNull();

    const action = screen.getByRole('button', { name: 'Change starting point' });
    expect(action.textContent).toBe('Change');
  });

  it('opens origin search when the expanded header\'s "Change" action is pressed', () => {
    useAppStore.setState({ origin: ORIGIN, tier: 'day' });
    renderList({ isExpanded: true });

    fireEvent.click(screen.getByRole('button', { name: 'Change starting point' }));

    expect(useAppStore.getState().searchMode).toBe('origin');
  });

  it('never opts Explore into the large title tier', () => {
    useAppStore.setState({ origin: ORIGIN });
    const { container } = renderList();

    expect(container.querySelector('.screen-header--large')).toBeNull();
  });
});

describe('ResultsList - Home Verdict placement and treatment', () => {
  it('renders nothing for Home Verdict when there is no home place', () => {
    const { container } = renderList({ home: null });
    expect(container.querySelector('.home-anchor')).toBeNull();
  });

  it('renders Home Verdict last, after the hero and every place row', () => {
    const home = scoredPlace('home', 'Vilnius', 40);
    const results = [scoredPlace('c1', 'Trakai', 78), scoredPlace('c2', 'Zarasai', 70)];
    const { container } = renderList({ home, results });

    const children = Array.from(container.querySelector('.results-list')?.children ?? []);
    const homeIndex = children.findIndex((el) => el.classList.contains('home-anchor'));

    expect(homeIndex).toBeGreaterThan(-1);
    expect(homeIndex).toBe(children.length - 1);
  });

  it('states the score as a plain number - no colour-coded score-badge pill', () => {
    const home = scoredPlace('home', 'Vilnius', 40);
    const { container } = renderList({ home });

    expect(container.querySelector('.score-badge')).toBeNull();
    expect(container.querySelector('.home-anchor-score')?.textContent).toBe('40');
  });

  it('keeps the Home-vs-best CompareBarRow intact when another place beats home', () => {
    const home = scoredPlace('home', 'Vilnius', 40);
    const results = [scoredPlace('c1', 'Trakai', 60)];
    renderList({ home, results });

    expect(screen.getByRole('img', { name: 'Home, 40' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Trakai, 60' })).toBeTruthy();
  });

  it('drops the CompareBarRow when home is already the sunniest place around', () => {
    const home = scoredPlace('home', 'Vilnius', 80);
    const results = [home];
    const { container } = renderList({ home, results });

    expect(container.querySelector('.home-anchor-compare')).toBeNull();
  });
});
