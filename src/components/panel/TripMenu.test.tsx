// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Trip } from '../../core/trip/trip';
import { useAppStore } from '../../state/store';
import { TripMenu } from './TripMenu';

const TRIP: Trip = {
  id: 't1',
  name: 'Coast',
  createdAt: '2026-12-01T00:00:00.000Z',
  stops: [
    {
      placeKey: 'c1',
      place: { key: 'c1', kind: 'city', name: 'Faro', country: 'PT', lat: 37, lon: -8, population: 1 },
      day: 1,
      seq: 0,
    },
  ],
};

const INITIAL = useAppStore.getInitialState();

beforeEach(() => {
  useAppStore.setState(INITIAL, true);
  useAppStore.setState({ trips: [TRIP], activeTripId: 't1' });
});
afterEach(cleanup);

function openMenu(props: Partial<Parameters<typeof TripMenu>[0]> = {}) {
  const onDeleted = vi.fn();
  render(<TripMenu trip={TRIP} canOptimize={false} onDeleted={onDeleted} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'More trip actions' }));
  return onDeleted;
}

describe('TripMenu', () => {
  it('asks before deleting and keeps the trip on cancel', () => {
    const onDeleted = openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete trip' }));
    expect(useAppStore.getState().trips).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(useAppStore.getState().trips).toHaveLength(1);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete trip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(useAppStore.getState().trips).toHaveLength(0);
    expect(onDeleted).toHaveBeenCalledOnce();
  });

  it('offers reordering only when there is something to reorder', () => {
    openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Optimize order' })).toBeNull();
    cleanup();
    openMenu({ canOptimize: true });
    expect(screen.getByRole('menuitem', { name: 'Optimize order' })).toBeTruthy();
  });

  it('has nothing to share on an empty trip', () => {
    openMenu({ trip: { ...TRIP, stops: [] } });
    expect(screen.queryByRole('menuitem', { name: 'Share trip' })).toBeNull();
  });
});
