// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place, ScoredPlace } from '../../core/types';
import { useAppStore } from '../../state/store';
import { WatchingView, watchingKicker } from './WatchingView';

afterEach(cleanup);

const initial = useAppStore.getInitialState();

beforeEach(() => {
  useAppStore.setState(initial, true);
});

const PLACE: Place = {
  key: 'c1',
  kind: 'city',
  name: 'Vilnius',
  country: 'Lithuania',
  countryCode: 'LT',
  population: 500000,
  lat: 54.68,
  lon: 25.27,
};

function scoredPlace(): ScoredPlace {
  const day = {
    date: '2026-08-10',
    sunshineDuration: 30000,
    daylightDuration: 50000,
    cloudCoverMean: 10,
    precipProbMax: 0,
    tempMax: 24,
    tempMin: 14,
    weatherCode: 0,
    score: 82,
  };
  return { place: PLACE, distanceKm: 12, days: [day], windowDays: [day], best: day, score: 82 };
}



let pinnedPlacesResult: { pinnedScored: ScoredPlace[]; isLoading: boolean } = {
  pinnedScored: [],
  isLoading: false,
};

vi.mock('../../hooks/usePinnedPlaces', () => ({
  usePinnedPlaces: () => pinnedPlacesResult,
}));

describe('watchingKicker', () => {
  it('renders nothing when there are no saved places', () => {
    expect(watchingKicker(0, null)).toBeUndefined();
  });

  it('shows only the count for a place that has never been opened - no fabricated timestamp', () => {
    expect(watchingKicker(1, null)).toBe('1 saved place');
    expect(watchingKicker(3, null)).toBe('3 saved places');
  });

  it('folds a real "last opened" relative time into the same line once one exists', () => {
    expect(watchingKicker(5, '3 h ago')).toBe('5 saved places · Last opened 3 h ago');
  });
});

describe('WatchingView header', () => {
  it('uses the large title tier and the design\'s plus-icon "Add" action', () => {
    pinnedPlacesResult = { pinnedScored: [], isLoading: false };
    render(<WatchingView />);

    expect(document.querySelector('.screen-header--large')).not.toBeNull();

    
    
    const action = document.querySelector('.screen-header .screen-header-action');
    expect(action?.getAttribute('aria-label')).toBe('Watch a place');
    expect(action?.textContent).toBe('Add');
  });

  it('shows the saved-place count with no "last opened" fragment when the hero has never been opened', () => {
    useAppStore.setState({ pinned: [PLACE] });
    pinnedPlacesResult = { pinnedScored: [scoredPlace()], isLoading: false };

    render(<WatchingView />);

    expect(document.querySelector('.screen-header-kicker')?.textContent).toBe('1 saved place');
    expect(screen.queryByText(/Last opened/)).toBeNull();
  });

  it('surfaces a real last-opened time in the kicker once the hero has been opened', () => {
    useAppStore.setState({
      pinned: [PLACE],
      watchOpenedAt: { [PLACE.key]: new Date().toISOString() },
    });
    pinnedPlacesResult = { pinnedScored: [scoredPlace()], isLoading: false };

    render(<WatchingView />);

    expect(document.querySelector('.screen-header-kicker')?.textContent).toBe(
      '1 saved place · Last opened just now'
    );
  });
});

describe('WatchingView hero', () => {
  
  
  
  it('opens the lead place, the same way the rows below it do', () => {
    useAppStore.setState({ pinned: [PLACE] });
    pinnedPlacesResult = { pinnedScored: [scoredPlace()], isLoading: false };

    render(<WatchingView />);

    const hero = screen.getByRole('button', {
      name: 'Best of what you watch, Vilnius, sun score 82',
    });
    fireEvent.click(hero);

    expect(useAppStore.getState().selectedPlaceKey).toBe(PLACE.key);
  });
});
