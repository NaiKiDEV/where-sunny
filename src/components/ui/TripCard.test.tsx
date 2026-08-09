// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { TripCard } from './TripCard';

// This project does not run vitest with `globals: true`, so testing-library
// never registers its own afterEach - without this, renders pile up in the
// document and role queries find several matches.
afterEach(cleanup);

const base = {
  name: 'Andalusian light',
  when: '9-14 Aug · 5 stops',
  stops: 'Cádiz · Tarifa · Ronda · Nerja · Málaga',
  distance: '1 940 km · 21 h drive',
};

const bars = (container: HTMLElement) => container.querySelectorAll('.trip-card-bar');

describe('TripCard', () => {
  it('renders one bar per day rather than the design six', () => {
    const three = render(<TripCard {...base} days={[80, 60, 40]} />);
    expect(bars(three.container)).toHaveLength(3);
    three.unmount();

    const six = render(<TripCard {...base} days={[80, 60, 40, 30, 70, 90]} />);
    expect(bars(six.container)).toHaveLength(6);
  });

  it('drops the profile row entirely when there are no days', () => {
    const { container } = render(<TripCard {...base} days={[]} />);
    expect(container.querySelector('.trip-card-profile')).toBeNull();
    expect(screen.getByText(base.name)).toBeTruthy();
  });

  it('shows the badge only when active', () => {
    const { container, rerender } = render(<TripCard {...base} days={[70]} />);
    expect(container.querySelector('.trip-card-badge')).toBeNull();

    rerender(<TripCard {...base} days={[70]} active />);
    expect(container.querySelector('.trip-card-badge')?.textContent).toBe('Active');

    rerender(<TripCard {...base} days={[70]} active badge="Current" />);
    expect(container.querySelector('.trip-card-badge')?.textContent).toBe('Current');
  });

  it('is only a button when it can be clicked', () => {
    const { container, unmount } = render(<TripCard {...base} days={[70]} />);
    expect(container.querySelector('button')).toBeNull();
    unmount();

    const onClick = vi.fn();
    render(<TripCard {...base} days={[70]} onClick={onClick} />);
    const button = screen.getByRole('button');
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('gives the button one coherent name instead of a run-together text dump', () => {
    render(<TripCard {...base} days={[70]} active onClick={() => {}} />);
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe(
      'Andalusian light, 9-14 Aug · 5 stops, Cádiz · Tarifa · Ronda · Nerja · Málaga, 1 940 km · 21 h drive, Active',
    );
  });
});
