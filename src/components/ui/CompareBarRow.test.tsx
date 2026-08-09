// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CompareBarRow } from './CompareBarRow';

afterEach(cleanup);

function bar(container: HTMLElement): HTMLElement {
  return container.querySelector('.compare-bar-row-bar') as HTMLElement;
}

describe('CompareBarRow', () => {
  it('sizes the bar as the score percent of the track', () => {
    const { container } = render(<CompareBarRow label="Now" score={88} />);
    expect(bar(container).style.width).toBe('88%');
  });

  it('clamps a below-range score to an empty bar instead of a negative width', () => {
    const { container } = render(<CompareBarRow label="Now" score={-20} />);
    expect(bar(container).style.width).toBe('0%');
  });

  it('clamps an above-range score to a full bar instead of overflowing', () => {
    const { container } = render(<CompareBarRow label="Now" score={140} />);
    expect(bar(container).style.width).toBe('100%');
  });

  it('colours the bottom band (0) with score-0', () => {
    const { container } = render(<CompareBarRow label="Now" score={0} />);
    expect(bar(container).style.background).toBe('var(--color-score-0)');
  });

  it('colours the top of the gloomy band (24) still with score-0', () => {
    const { container } = render(<CompareBarRow label="Now" score={24} />);
    expect(bar(container).style.background).toBe('var(--color-score-0)');
  });

  it('colours the first dull score (25) with score-1', () => {
    const { container } = render(<CompareBarRow label="Now" score={25} />);
    expect(bar(container).style.background).toBe('var(--color-score-1)');
  });

  it('colours the first glorious score (85) with score-4', () => {
    const { container } = render(<CompareBarRow label="Now" score={85} />);
    expect(bar(container).style.background).toBe('var(--color-score-4)');
  });

  it('exposes one accessible name pairing the label with the (clamped) score', () => {
    const { container } = render(<CompareBarRow label="Home" score={130} />);
    const row = container.querySelector('.compare-bar-row') as HTMLElement;
    expect(row.getAttribute('role')).toBe('img');
    expect(row.getAttribute('aria-label')).toBe('Home, 100');
  });

  it('hides the label, track and value from assistive tech individually', () => {
    const { container } = render(<CompareBarRow label="Now" score={88} />);
    expect(container.querySelector('.compare-bar-row-label')?.getAttribute('aria-hidden')).toBe(
      'true'
    );
    expect(container.querySelector('.compare-bar-row-track')?.getAttribute('aria-hidden')).toBe(
      'true'
    );
    expect(container.querySelector('.compare-bar-row-value')?.getAttribute('aria-hidden')).toBe(
      'true'
    );
  });

  it('renders the given label and rounded score as visible text', () => {
    const { container } = render(<CompareBarRow label="Now" score={87.6} />);
    expect(container.querySelector('.compare-bar-row-label')?.textContent).toBe('Now');
    expect(container.querySelector('.compare-bar-row-value')?.textContent).toBe('88');
  });
});
