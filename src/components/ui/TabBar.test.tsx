// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Route, Settings, Star, Sun } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabBar, type TabBarItem } from './TabBar';

afterEach(cleanup);

const FOUR_ITEMS: TabBarItem[] = [
  { id: 'explore', label: 'Explore', icon: Sun },
  { id: 'trips', label: 'Trips', icon: Route },
  { id: 'watching', label: 'Watching', icon: Star },
  { id: 'you', label: 'You', icon: Settings },
];

describe('TabBar', () => {
  it('renders one button per item, for any length of list', () => {
    render(
      <TabBar items={FOUR_ITEMS} value="explore" onChange={() => {}} ariaLabel="Main" />
    );
    expect(screen.getAllByRole('button')).toHaveLength(4);

    cleanup();

    const twoItems = FOUR_ITEMS.slice(0, 2);
    render(<TabBar items={twoItems} value="explore" onChange={() => {}} ariaLabel="Main" />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('marks only the tab matching value with aria-current=page', () => {
    render(
      <TabBar items={FOUR_ITEMS} value="watching" onChange={() => {}} ariaLabel="Main" />
    );
    const trips = screen.getByText('Trips').closest('button') as HTMLButtonElement;
    const watching = screen.getByText('Watching').closest('button') as HTMLButtonElement;
    expect(trips.getAttribute('aria-current')).toBeNull();
    expect(watching.getAttribute('aria-current')).toBe('page');
  });

  it('moves one shared indicator to the active tab', () => {
    const bar = (value: string) => (
      <TabBar items={FOUR_ITEMS} value={value} onChange={() => {}} ariaLabel="Main" />
    );
    const { container, rerender } = render(bar('explore'));
    const nav = screen.getByRole('navigation');
    const indicator = container.querySelector('.tab-bar-indicator');
    expect(nav.style.getPropertyValue('--tab-index')).toBe('0');

    rerender(bar('watching'));
    expect(nav.style.getPropertyValue('--tab-index')).toBe('2');
    expect(container.querySelector('.tab-bar-indicator')).toBe(indicator);
  });

  it('calls onChange with the clicked tab id', () => {
    const onChange = vi.fn();
    render(<TabBar items={FOUR_ITEMS} value="explore" onChange={onChange} ariaLabel="Main" />);
    fireEvent.click(screen.getByText('You'));
    expect(onChange).toHaveBeenCalledWith('you');
  });

  it('renders a badge only when it is a positive number', () => {
    const items: TabBarItem[] = [
      { id: 'trips', label: 'Trips', icon: Route, badge: 3 },
      { id: 'watching', label: 'Watching', icon: Star, badge: 0 },
      { id: 'you', label: 'You', icon: Settings },
    ];
    render(<TabBar items={items} value="trips" onChange={() => {}} ariaLabel="Main" />);

    const tripsButton = screen.getByText('Trips').closest('button') as HTMLButtonElement;
    expect(tripsButton.querySelector('.tab-bar-badge')?.textContent).toBe('3');

    const watchingButton = screen.getByText('Watching').closest('button') as HTMLButtonElement;
    expect(watchingButton.querySelector('.tab-bar-badge')).toBeNull();

    const youButton = screen.getByText('You').closest('button') as HTMLButtonElement;
    expect(youButton.querySelector('.tab-bar-badge')).toBeNull();
  });
});
