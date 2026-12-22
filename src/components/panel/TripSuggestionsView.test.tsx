// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Suggestion, SuggestionKind } from '../../core/trip/solver';
import type { Place } from '../../core/types';
import { useAppStore } from '../../state/store';
import { useMapTrip } from '../map/useMapTrip';
import { TripSuggestionsView } from './TripSuggestionsView';

function place(key: string, name: string, lat: number): Place {
  return { key, kind: 'city', name, country: 'PT', lat, lon: -9, population: 1000 };
}

const LISBON = place('c1', 'Lisbon', 38.7);
const PORTO = place('c2', 'Porto', 41.1);
const FARO = place('c3', 'Faro', 37);

function suggestion(kind: SuggestionKind, places: Place[]): Suggestion {
  return {
    kind,
    stops: places.map((p, i) => ({
      placeKey: p.key,
      place: p,
      day: i + 1,
      nights: 2,
      avgScore: 80.4,
      estimatedMinutes: 60,
      estimatedKm: 80,
    })),
    avgScore: 80,
    totalEstimatedMinutes: 60,
    totalEstimatedKm: 80,
    vsStayingHome: 10,
  };
}

const hook = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('../../hooks/useTripSuggestions', () => ({ useTripSuggestions: () => hook.value }));
vi.mock('../../hooks/useTripPlan', () => ({
  useTripPlan: () => ({ byKey: new Map(), isLoading: false }),
}));
vi.mock('../widgets/DateRangeControl', () => ({ DateRangeControl: () => null }));

function suggestionsAre(suggestions: Suggestion[]) {
  hook.value = {
    result: { suggestions, stayingHomeAvg: 50, declineReason: null },
    isLoading: false,
    dates: [],
    candidateCount: 3,
  };
}

const INITIAL = useAppStore.getInitialState();
const namesOnMap = () => renderHook(() => useMapTrip()).result.current.previewStops.map((s) => s.name);

beforeEach(() => {
  useAppStore.setState(INITIAL, true);
  useAppStore.setState({ origin: { lat: 40, lon: -8, label: 'Home' } });
  useAppStore.getState().openSuggest(null);
  suggestionsAre([
    suggestion('best-sun', [LISBON, PORTO]),
    suggestion('least-driving', [FARO]),
  ]);
});

afterEach(cleanup);

describe('suggested trips on the map', () => {
  it('shows the first suggestion, then whichever one is picked', () => {
    render(<TripSuggestionsView />);
    expect(namesOnMap()).toEqual(['Lisbon', 'Porto']);

    fireEvent.click(screen.getByRole('button', { name: 'Show Faro on the map' }));
    expect(namesOnMap()).toEqual(['Faro']);
    expect(
      screen.getByRole('button', { name: 'Show Faro on the map' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('keeps the pick when the suggestions are worked out again, and falls back when it is gone', () => {
    const view = render(<TripSuggestionsView />);
    fireEvent.click(screen.getByRole('button', { name: 'Show Faro on the map' }));

    suggestionsAre([suggestion('best-sun', [LISBON]), suggestion('least-driving', [PORTO])]);
    view.rerender(<TripSuggestionsView />);
    expect(namesOnMap()).toEqual(['Porto']);

    suggestionsAre([suggestion('best-sun', [LISBON])]);
    view.rerender(<TripSuggestionsView />);
    expect(namesOnMap()).toEqual(['Lisbon']);
  });

  it('starts at the origin and only returns there for a round trip', () => {
    render(<TripSuggestionsView />);
    const lats = () =>
      renderHook(() => useMapTrip()).result.current.previewChain.map((point) => point.lat);

    useAppStore.getState().setSuggestParams({ shape: 'one-way' });
    expect(lats()).toEqual([40, 38.7, 41.1]);
    useAppStore.getState().setSuggestParams({ shape: 'loop' });
    expect(lats()).toEqual([40, 38.7, 41.1, 40]);
  });

  it('clears the map when suggestions are closed', () => {
    render(<TripSuggestionsView />);
    useAppStore.getState().closeSuggest();
    expect(namesOnMap()).toEqual([]);
  });

  it('uses the suggestion that is picked', () => {
    render(<TripSuggestionsView />);
    fireEvent.click(screen.getByRole('button', { name: 'Show Faro on the map' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use this trip' }));
    expect(useAppStore.getState().trips.map((trip) => trip.name)).toEqual(['Faro']);
  });

  it('says the forecast failed and offers a retry instead of finding nothing', () => {
    const retry = vi.fn();
    hook.value = { result: null, isLoading: false, isError: true, retry, candidateCount: 0 };
    render(<TripSuggestionsView />);
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load forecasts");
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('blames the stops already in the trip, not the range, when they do not fit', () => {
    const stop = { placeKey: LISBON.key, place: LISBON, day: 1, seq: 0 };
    const trip = {
      id: 't',
      name: 'Coast',
      origin: { lat: 40, lon: -8, label: 'Home' },
      createdAt: '2026-08-01T00:00:00.000Z',
      stops: [stop],
    };
    useAppStore.setState({ trips: [trip], suggestSeedTripId: 't' });
    hook.value = {
      result: { suggestions: [], stayingHomeAvg: 50, declineReason: 'no-reachable-places' },
      isLoading: false,
      candidateCount: 220,
    };
    render(<TripSuggestionsView />);
    expect(screen.getByRole('status').textContent).toContain('Your stops need more room');
    expect(screen.queryByText('Nothing in range')).toBeNull();
  });

  it('brings the map into view on a phone when the sheet covers it', () => {
    const onShowMap = vi.fn();
    render(<TripSuggestionsView onShowMap={onShowMap} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show Lisbon to Porto on the map' }));
    expect(onShowMap).toHaveBeenCalledOnce();
  });
});
