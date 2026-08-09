// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SunBar } from './SunBar';

afterEach(cleanup);

/** Reads the inline custom property the fill's height is driven by. */
function fillHeightPct(container: HTMLElement): string {
  const fill = container.querySelector('.sun-bar-fill') as HTMLElement;
  return fill.style.getPropertyValue('--sun-bar-fill');
}

function fillColor(container: HTMLElement): string {
  const fill = container.querySelector('.sun-bar-fill') as HTMLElement;
  return fill.style.background;
}

describe('SunBar', () => {
  it('colours the bottom band (0) with score-0', () => {
    const { container } = render(<SunBar score={0} />);
    expect(fillColor(container)).toBe('var(--color-score-0)');
  });

  it('colours the top of the gloomy band (24) still with score-0', () => {
    const { container } = render(<SunBar score={24} />);
    expect(fillColor(container)).toBe('var(--color-score-0)');
  });

  it('colours the first dull score (25) with score-1', () => {
    const { container } = render(<SunBar score={25} />);
    expect(fillColor(container)).toBe('var(--color-score-1)');
  });

  it('colours the first fair score (45) with score-2', () => {
    const { container } = render(<SunBar score={45} />);
    expect(fillColor(container)).toBe('var(--color-score-2)');
  });

  it('colours the first bright score (65) with score-3', () => {
    const { container } = render(<SunBar score={65} />);
    expect(fillColor(container)).toBe('var(--color-score-3)');
  });

  it('colours the first glorious score (85) and the ceiling (100) with score-4', () => {
    const glorious = render(<SunBar score={85} />);
    expect(fillColor(glorious.container)).toBe('var(--color-score-4)');
    glorious.unmount();

    const { container } = render(<SunBar score={100} />);
    expect(fillColor(container)).toBe('var(--color-score-4)');
  });

  it('clamps a below-range score to an empty fill instead of a negative height', () => {
    const { container } = render(<SunBar score={-5} />);
    expect(fillHeightPct(container)).toBe('0%');
  });

  it('clamps an above-range score to a full fill instead of overflowing', () => {
    const { container } = render(<SunBar score={130} />);
    expect(fillHeightPct(container)).toBe('100%');
  });

  it('exposes role="img" with the given label when one is provided', () => {
    const { container } = render(<SunBar score={70} label="Sun score 70, Bright" />);
    const track = container.querySelector('.sun-bar') as HTMLElement;
    expect(track.getAttribute('role')).toBe('img');
    expect(track.getAttribute('aria-label')).toBe('Sun score 70, Bright');
    expect(track.hasAttribute('aria-hidden')).toBe(false);
  });

  it('renders aria-hidden with no role when no label is given', () => {
    const { container } = render(<SunBar score={70} />);
    const track = container.querySelector('.sun-bar') as HTMLElement;
    expect(track.hasAttribute('role')).toBe(false);
    expect(track.getAttribute('aria-hidden')).toBe('true');
  });
});
