// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PlaceRow } from './PlaceRow';

afterEach(cleanup);

describe('PlaceRow', () => {
  it('renders the rank when one is given', () => {
    const { container } = render(
      <PlaceRow name="Cádiz" flag="ES" meta="13h sun · 28° · 1 940 km" score={92} rank={1} />
    );
    expect(container.querySelector('.place-row-rank')?.textContent).toBe('1');
  });

  it('omits the rank element when none is given', () => {
    const { container } = render(
      <PlaceRow name="Cádiz" flag="ES" meta="13h sun · 28° · 1 940 km" score={92} />
    );
    expect(container.querySelector('.place-row-rank')).toBeNull();
  });

  it('renders a real button when onClick is given', () => {
    const { container } = render(
      <PlaceRow name="Cádiz" flag="ES" meta="13h sun · 28° · 1 940 km" score={92} onClick={() => {}} />
    );
    expect(container.querySelector('button.place-row')).not.toBeNull();
  });

  it('renders a plain, non-button element when onClick is omitted', () => {
    const { container } = render(
      <PlaceRow name="Cádiz" flag="ES" meta="13h sun · 28° · 1 940 km" score={92} />
    );
    expect(container.querySelector('button')).toBeNull();
    const root = container.querySelector('.place-row');
    expect(root?.tagName).toBe('DIV');
    expect(root?.getAttribute('role')).toBe('group');
  });

  it('rounds a fractional score for display', () => {
    const { container } = render(
      <PlaceRow name="Cádiz" flag="ES" meta="13h sun · 28° · 1 940 km" score={91.6} />
    );
    expect(container.querySelector('.place-row-score')?.textContent).toBe('92');
  });

  it('composes name, flag, meta and score into one accessible name', () => {
    const { container } = render(
      <PlaceRow name="Cádiz" flag="ES" meta="13h sun · 28° · 1 940 km" score={92} rank={1} />
    );
    const label = container.querySelector('.place-row')?.getAttribute('aria-label');
    expect(label).toBe('Rank 1, Cádiz, ES, 13h sun · 28° · 1 940 km, sun score 92');
  });
});
