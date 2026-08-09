// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ScoreSeal } from './ScoreSeal';

afterEach(cleanup);

function seal(container: HTMLElement): HTMLElement {
  return container.querySelector('.score-seal') as HTMLElement;
}

describe('ScoreSeal', () => {
  it('colours the bottom band (0) with score-0', () => {
    const { container } = render(<ScoreSeal score={0} />);
    expect(seal(container).style.background).toBe('var(--color-score-0)');
  });

  it('colours the top of the gloomy band (24) still with score-0', () => {
    const { container } = render(<ScoreSeal score={24} />);
    expect(seal(container).style.background).toBe('var(--color-score-0)');
  });

  it('colours the first dull score (25) with score-1', () => {
    const { container } = render(<ScoreSeal score={25} />);
    expect(seal(container).style.background).toBe('var(--color-score-1)');
  });

  it('colours the first fair score (45) with score-2', () => {
    const { container } = render(<ScoreSeal score={45} />);
    expect(seal(container).style.background).toBe('var(--color-score-2)');
  });

  it('colours the first bright score (65) with score-3', () => {
    const { container } = render(<ScoreSeal score={65} />);
    expect(seal(container).style.background).toBe('var(--color-score-3)');
  });

  it('colours the first glorious score (85) and the ceiling (100) with score-4', () => {
    const glorious = render(<ScoreSeal score={85} />);
    expect(seal(glorious.container).style.background).toBe('var(--color-score-4)');
    glorious.unmount();

    const { container } = render(<ScoreSeal score={100} />);
    expect(seal(container).style.background).toBe('var(--color-score-4)');
  });

  it('rounds a fractional score for display and defaults the word from the ramp', () => {
    const { container } = render(<ScoreSeal score={91.6} />);
    expect(container.querySelector('.score-seal-value')?.textContent).toBe('92');
    expect(container.querySelector('.score-seal-word')?.textContent).toBe('Glorious');
    expect(seal(container).getAttribute('aria-label')).toBe('92, Glorious');
  });

  it('lets a custom word override the ramp default', () => {
    const { container } = render(<ScoreSeal score={92} word="Radiant" />);
    expect(container.querySelector('.score-seal-word')?.textContent).toBe('Radiant');
    expect(seal(container).getAttribute('aria-label')).toBe('92, Radiant');
  });

  it('gives the low band light ink rather than the dark ink every other band uses', () => {
    const low = render(<ScoreSeal score={10} />);
    expect(seal(low.container).style.color).toBe('rgb(255, 253, 248)');
    low.unmount();

    const mid = render(<ScoreSeal score={50} />);
    expect(seal(mid.container).style.color).toBe('rgb(35, 27, 16)');
  });

  it('exposes the value and word as one accessible name via role="img"', () => {
    const { container } = render(<ScoreSeal score={88} />);
    const node = seal(container);
    expect(node.getAttribute('role')).toBe('img');
    expect(container.querySelectorAll('[aria-hidden="true"]').length).toBe(2);
  });

  it('drives the frame edge length from the size prop', () => {
    const { container } = render(<ScoreSeal score={70} size={48} />);
    expect(seal(container).style.getPropertyValue('--seal-size')).toBe('48px');
  });
});
