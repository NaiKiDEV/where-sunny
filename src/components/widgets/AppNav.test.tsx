// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAppStore } from '../../state/store';
import { AppNav } from './AppNav';

afterEach(cleanup);

const initial = useAppStore.getInitialState();

beforeEach(() => {
  useAppStore.setState(initial, true);
});

describe('AppNav - dock visibility on pushed surfaces', () => {
  it('shows the dock on the You tab with no detail open', () => {
    useAppStore.setState({ tab: 'you', youDetail: null });
    const { container } = render(<AppNav />);
    expect(container.querySelector('.app-nav')).not.toBeNull();
  });

  it.each(['passport', 'currency', 'warmth'] as const)(
    'hides the dock while the %s pushed surface is open',
    (detail) => {
      useAppStore.setState({ tab: 'you', youDetail: detail });
      const { container } = render(<AppNav />);
      expect(container.querySelector('.app-nav')).toBeNull();
    },
  );

  it('shows the dock again once the detail surface closes', () => {
    useAppStore.setState({ tab: 'you', youDetail: 'currency' });
    const { container, rerender } = render(<AppNav />);
    expect(container.querySelector('.app-nav')).toBeNull();

    useAppStore.setState({ youDetail: null });
    rerender(<AppNav />);
    expect(container.querySelector('.app-nav')).not.toBeNull();
  });

  // Regression for the class of bug covered in ResultsPanel.test.tsx's
  // "self-healing selectedPlaceKey" suite: a pushed-surface flag with no data
  // to go stale against (unlike selectedPlaceKey, which ResultsPanel resolves)
  // must instead be cleared by every transition that leaves its tab. The only
  // reachable path to `enterTripView` is the "Start trip view" button inside
  // an open trip itinerary, so `itineraryOpen` is true right up until it
  // fires - it used to survive the tab flip to 'explore' and stay orphaned
  // after `exitTripView`, leaving the dock hidden with no way back short of a
  // reload.
  it('does not stay hidden after entering and exiting the in-trip view with the itinerary open', () => {
    useAppStore.setState({ tab: 'trips', itineraryOpen: true });
    const { container, rerender } = render(<AppNav />);
    expect(container.querySelector('.app-nav')).toBeNull();

    useAppStore.getState().enterTripView('trip-1');
    useAppStore.getState().exitTripView();
    rerender(<AppNav />);
    expect(container.querySelector('.app-nav')).not.toBeNull();
  });
});
