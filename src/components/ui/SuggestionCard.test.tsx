// @vitest-environment jsdom
import { Sun } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SuggestionCard } from './SuggestionCard';

// This project does not run vitest with `globals: true`, so testing-library
// never registers its own afterEach - without this, renders pile up in the
// document and role queries find several matches.
afterEach(cleanup);

const base = {
  kindIcon: Sun,
  kindLabel: 'Sunniest overall',
  name: 'Andalusian light',
  stops: 'Cádiz · Tarifa · Ronda · Nerja · Málaga',
  score: 87,
  stats: '5 days · 21 h drive · 87 avg',
  actionLabel: 'Preview',
};

const bars = (container: HTMLElement) => container.querySelectorAll('.suggestion-offer-bar');
const compareRows = (container: HTMLElement) => container.querySelectorAll('.compare-bar-row');

describe('SuggestionCard', () => {
  it('renders one bar per day rather than the design six', () => {
    const three = render(<SuggestionCard {...base} days={[80, 60, 40]} />);
    expect(bars(three.container)).toHaveLength(3);
    three.unmount();

    const six = render(<SuggestionCard {...base} days={[80, 60, 40, 30, 70, 90]} />);
    expect(bars(six.container)).toHaveLength(6);
  });

  it('drops the profile row entirely when there are no days', () => {
    const { container } = render(<SuggestionCard {...base} days={[]} />);
    expect(container.querySelector('.suggestion-offer-profile')).toBeNull();
    expect(screen.getByText(base.name)).toBeTruthy();
  });

  it('fires onAction when the footer button is clicked', () => {
    const onAction = vi.fn();
    render(<SuggestionCard {...base} days={[70]} onAction={onAction} />);
    screen.getByRole('button', { name: 'Preview' }).click();
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('applies its own class for the highlighted/recommended variant', () => {
    const { container, rerender } = render(<SuggestionCard {...base} days={[70]} />);
    expect(container.querySelector('.suggestion-offer-card')?.className).not.toContain(
      'is-highlighted',
    );

    rerender(<SuggestionCard {...base} days={[70]} highlighted />);
    expect(container.querySelector('.suggestion-offer-card')?.className).toContain(
      'is-highlighted',
    );
  });

  it('draws the "+N vs staying home" spine as a Home/This trip bar pair when a home score is given', () => {
    const { container } = render(<SuggestionCard {...base} days={[70]} homeScore={72} />);
    const rows = compareRows(container);
    expect(rows).toHaveLength(2);
    expect(rows[0].getAttribute('aria-label')).toBe('Home, 72');
    expect(rows[1].getAttribute('aria-label')).toBe('This trip, 87');
  });

  it('omits the compare row entirely when there is no meaningful delta to draw (no home score given)', () => {
    const { container } = render(<SuggestionCard {...base} days={[70]} />);
    expect(container.querySelector('.suggestion-offer-compare')).toBeNull();
    expect(compareRows(container)).toHaveLength(0);
  });

  it('still draws the pair at a zero delta rather than hiding it - a trip barely beating home is real information', () => {
    const { container } = render(
      <SuggestionCard {...base} days={[70]} score={80} homeScore={80} />,
    );
    const rows = compareRows(container);
    expect(rows).toHaveLength(2);
    expect(rows[0].getAttribute('aria-label')).toBe('Home, 80');
    expect(rows[1].getAttribute('aria-label')).toBe('This trip, 80');
  });
});
