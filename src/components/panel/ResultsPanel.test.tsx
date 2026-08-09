// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place, ScoredDay, ScoredPlace } from '../../core/types';
import { useAppStore } from '../../state/store';
import { AppNav } from '../widgets/AppNav';
import { ResultsPanel } from './ResultsPanel';

vi.mock('../../hooks/useMediaQuery', () => ({ useIsMobile: () => true }));

afterEach(cleanup);

const initial = useAppStore.getInitialState();

beforeEach(() => {
  useAppStore.setState(initial, true);
});

function renderPanel() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <ResultsPanel results={[]} pinnedScored={[]} home={null} isLoading={false} error={null} />
    </QueryClientProvider>,
  );
}

describe('ResultsPanel - mobile drawer around You\'s pushed surfaces', () => {
  it('keeps the drawer mounted while a You detail surface (currency/passport/warmth) is open', () => {
    useAppStore.setState({ tab: 'you' });
    const { container } = renderPanel();

    expect(container.querySelector('.drawer-content')).not.toBeNull();

    act(() => {
      useAppStore.getState().setYouDetail('currency');
    });

    expect(container.querySelector('.drawer-content')).not.toBeNull();
    expect(screen.getByText('Currency')).toBeTruthy();
  });

  it('still unmounts the drawer for the old kind of overlay (searchMode) - the contrast case', () => {
    useAppStore.setState({ tab: 'explore', searchMode: 'explore' });
    const { container } = renderPanel();

    expect(container.querySelector('.drawer-content')).toBeNull();
  });
});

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
    country: 'PT',
    population: 500_000,
    lat: 38.7,
    lon: -9.1,
  };
}

function scoredPlace(key: string, name: string, score = 60): ScoredPlace {
  const d = day({ score });
  return { place: place(key, name), distanceKm: 12, days: [d], windowDays: [d], best: d, score };
}

describe('ResultsPanel - self-healing selectedPlaceKey', () => {
  it('clears a selectedPlaceKey that resolves to nothing once loading has settled', () => {
    useAppStore.setState({ tab: 'explore', selectedPlaceKey: 'ghost-key' });

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ResultsPanel results={[]} pinnedScored={[]} home={null} isLoading={false} error={null} />
      </QueryClientProvider>,
    );

    expect(useAppStore.getState().selectedPlaceKey).toBeNull();
  });

  it('does not evict the key while a fetch is still in flight', () => {
    useAppStore.setState({ tab: 'explore', selectedPlaceKey: 'ghost-key' });

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ResultsPanel results={[]} pinnedScored={[]} home={null} isLoading error={null} />
      </QueryClientProvider>,
    );

    expect(useAppStore.getState().selectedPlaceKey).toBe('ghost-key');
  });

  it('leaves a selectedPlaceKey alone once it resolves against results', () => {
    useAppStore.setState({ tab: 'explore', selectedPlaceKey: 'c1' });

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ResultsPanel
          results={[scoredPlace('c1', 'Trakai')]}
          pinnedScored={[]}
          home={null}
          isLoading={false}
          error={null}
        />
      </QueryClientProvider>,
    );

    expect(useAppStore.getState().selectedPlaceKey).toBe('c1');
  });

  it('leaves a selectedPlaceKey alone once it resolves against pinnedScored or home', () => {
    useAppStore.setState({ tab: 'explore', selectedPlaceKey: 'home' });

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ResultsPanel
          results={[]}
          pinnedScored={[scoredPlace('p1', 'Porto')]}
          home={scoredPlace('home', 'Origin')}
          isLoading={false}
          error={null}
        />
      </QueryClientProvider>,
    );

    expect(useAppStore.getState().selectedPlaceKey).toBe('home');
  });

  it('leaves the tab dock recoverable instead of stuck hidden behind an unresolvable key', () => {
    useAppStore.setState({ tab: 'explore', selectedPlaceKey: 'ghost-key' });

    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <AppNav />
        <ResultsPanel results={[]} pinnedScored={[]} home={null} isLoading={false} error={null} />
      </QueryClientProvider>,
    );

    expect(container.querySelector('.app-nav')).not.toBeNull();
  });
});
