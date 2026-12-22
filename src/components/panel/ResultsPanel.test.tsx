// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place, ScoredDay, ScoredPlace } from '../../core/types';
import { useAppStore } from '../../state/store';
import { AppNav } from '../widgets/AppNav';
import { ResultsPanel } from './ResultsPanel';

const media = vi.hoisted(() => ({ isMobile: true }));

vi.mock('../../hooks/useMediaQuery', () => ({ useIsMobile: () => media.isMobile }));

vi.mock('./WatchingView', () => {
  throw new Error('chunk gone');
});

afterEach(cleanup);

const initial = useAppStore.getInitialState();

beforeEach(() => {
  media.isMobile = true;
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
  it('keeps the drawer mounted while a You detail surface (currency/passport/warmth) is open', async () => {
    useAppStore.setState({ tab: 'you' });
    const { container } = renderPanel();

    expect(container.querySelector('.drawer-content')).not.toBeNull();

    act(() => {
      useAppStore.getState().setYouDetail('currency');
    });

    expect(container.querySelector('.drawer-content')).not.toBeNull();
    expect(await screen.findByText('Currency')).toBeTruthy();
  });

  it('leaves the pinned footer and the page behind the sheet readable to screen readers', () => {
    const { container } = renderPanel();
    const footer = container.querySelector('.panel-footer-slot--dock');
    expect(footer).not.toBeNull();
    expect(footer?.closest('[aria-hidden="true"]')).toBeNull();
    expect(container.getAttribute('aria-hidden')).toBeNull();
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

function primeScrollTop(node: Element, value: number) {
  Object.defineProperty(node, 'scrollTop', { value, writable: true, configurable: true });
}

describe('ResultsPanel - desktop column', () => {
  it('renders the filters inside the column on Explore', () => {
    media.isMobile = false;
    useAppStore.setState({ tab: 'explore' });
    const { container } = renderPanel();

    expect(container.querySelector('.results-panel > .drawer-controls')).not.toBeNull();
    expect(container.querySelector('.results-panel > .results-panel-scroll')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Pick exact travel dates' })).toBeTruthy();
  });

  it('drops the filters on tabs they do not apply to', async () => {
    media.isMobile = false;
    useAppStore.setState({ tab: 'you' });
    const { container } = renderPanel();

    expect(container.querySelector('.drawer-controls')).toBeNull();
    expect(container.querySelector('.results-panel-scroll')).not.toBeNull();
    await screen.findByText('Currency');
  });

  it('shows the expanded Explore header, since the column is always fully open', () => {
    media.isMobile = false;
    useAppStore.setState({ tab: 'explore', origin: { lat: 54.7, lon: 25.3, label: 'Vilnius' } });
    renderListPanel();

    expect(screen.getByRole('button', { name: 'Change starting point' })).toBeTruthy();
  });
});

describe('ResultsPanel - mobile drawer Explore header', () => {
  it('keeps the resting header until the sheet is pulled to the top snap', () => {
    media.isMobile = true;
    useAppStore.setState({ tab: 'explore', origin: { lat: 54.7, lon: 25.3, label: 'Vilnius' } });
    renderListPanel();

    expect(screen.queryByRole('button', { name: 'Change starting point' })).toBeNull();
  });
});

function renderListPanel() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ResultsPanel
        results={[scoredPlace('c1', 'Trakai'), scoredPlace('c2', 'Porto')]}
        pinnedScored={[]}
        home={null}
        isLoading={false}
        error={null}
      />
    </QueryClientProvider>,
  );
}

function scrollList(scroller: Element, offset: number) {
  primeScrollTop(scroller, offset);
  fireEvent.scroll(scroller);
}

describe.each([
  { label: 'mobile drawer', isMobile: true, selector: '.drawer-scroll' },
  { label: 'desktop column', isMobile: false, selector: '.results-panel-scroll' },
])('ResultsPanel - $label scroll position', ({ isMobile, selector }) => {
  function setup() {
    media.isMobile = isMobile;
    useAppStore.setState({ tab: 'explore' });
    const { container } = renderListPanel();
    const scroller = container.querySelector(selector);
    if (!scroller) throw new Error(`missing ${selector}`);
    return scroller;
  }

  it('opens a detail at the top and restores the list offset on Back', () => {
    const scroller = setup();
    scrollList(scroller, 480);

    act(() => {
      useAppStore.setState({ selectedPlaceKey: 'c1' });
    });

    expect(scroller.querySelector('.place-detail')).not.toBeNull();
    expect(scroller.scrollTop).toBe(0);

    act(() => {
      useAppStore.getState().closeDetail();
    });

    expect(scroller.querySelector('.place-detail')).toBeNull();
    expect(scroller.scrollTop).toBe(480);
  });

  it('starts a lazy tab at the top once it has loaded and restores the list on return', async () => {
    const scroller = setup();
    scrollList(scroller, 320);

    act(() => {
      useAppStore.setState({ tab: 'you' });
    });
    await screen.findByText('Currency');

    expect(scroller.scrollTop).toBe(0);

    act(() => {
      useAppStore.setState({ tab: 'explore' });
    });

    expect(scroller.scrollTop).toBe(320);
  });

  it('does not let scrolling inside a detail overwrite the saved list offset', () => {
    const scroller = setup();
    scrollList(scroller, 480);

    act(() => {
      useAppStore.setState({ selectedPlaceKey: 'c1' });
    });
    scrollList(scroller, 900);

    act(() => {
      useAppStore.getState().closeDetail();
    });

    expect(scroller.scrollTop).toBe(480);
  });
});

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

describe('ResultsPanel - a lazy view whose chunk has gone stale', () => {
  it('shows a reload fallback inside the panel instead of unmounting the app', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    useAppStore.setState({ tab: 'watching' });
    const { container } = renderPanel();

    expect(await screen.findByRole('button', { name: 'Reload' })).toBeTruthy();
    expect(container.querySelector('.drawer-content')).not.toBeNull();

    vi.restoreAllMocks();
  });
});
