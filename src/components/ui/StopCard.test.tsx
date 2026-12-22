// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StopCard } from './StopCard';

afterEach(cleanup);

describe('StopCard', () => {
  it('renders the name, country, meta and rounded score', () => {
    const { getByText } = render(
      <StopCard name="Cádiz" country="ES" meta="13 h sun · 28° · sets 21:06" score={91.6} />,
    );
    expect(getByText('Cádiz')).toBeTruthy();
    expect(getByText('ES')).toBeTruthy();
    expect(getByText('13 h sun · 28° · sets 21:06')).toBeTruthy();
    expect(getByText('92')).toBeTruthy();
  });

  it('renders a plain element with no accessible-name override when onClick is omitted', () => {
    const { container } = render(
      <StopCard name="Cádiz" country="ES" meta="13 h sun · 28° · sets 21:06" score={92} />,
    );
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('div.stop-card')).not.toBeNull();
  });

  it('renders a real button with one coherent accessible name when onClick is given', () => {
    const onClick = vi.fn();
    const { getByRole } = render(
      <StopCard
        name="Cádiz"
        country="ES"
        meta="13 h sun · 28° · sets 21:06"
        score={92}
        onClick={onClick}
      />,
    );
    const button = getByRole('button', {
      name: 'Cádiz, ES, 13 h sun · 28° · sets 21:06, sun score 92',
    });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('merges a caller className onto the root', () => {
    const { container } = render(
      <StopCard
        name="Cádiz"
        country="ES"
        meta="13 h sun · 28° · sets 21:06"
        score={92}
        className="is-current"
      />,
    );
    const root = container.querySelector('.stop-card');
    expect(root?.classList.contains('is-current')).toBe(true);
  });

  it('shows a dash instead of a false zero when there is no forecast', () => {
    const { container } = render(
      <StopCard name="Ronda" country="ES" meta="No forecast yet" score={null} />,
    );
    expect(container.querySelector('.stop-card-score')?.textContent).toBe('-');
    expect(container.querySelector('.stop-card')?.classList.contains('is-dim')).toBe(true);
  });

  it('names its place in the route when numbered', () => {
    const { container } = render(
      <StopCard number={3} name="Ronda" country="ES" meta="sunny" score={90} onClick={() => {}} />,
    );
    expect(container.querySelector('.stop-card-number')?.textContent).toBe('3');
    expect(container.querySelector('button')?.getAttribute('aria-label')).toContain('Stop 3, Ronda');
    expect(container.querySelector('.stop-card')?.classList.contains('is-dim')).toBe(false);
  });
});
