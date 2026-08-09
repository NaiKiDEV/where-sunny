// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { MapPin } from 'lucide-react';
import { afterEach, describe, expect, it } from 'vitest';
import { SearchMatchRow } from './SearchMatchRow';

afterEach(cleanup);

function pill(container: HTMLElement): HTMLElement {
  return container.querySelector('.search-match-row-score') as HTMLElement;
}

describe('SearchMatchRow', () => {
  it('rounds a fractional score for display', () => {
    const { container } = render(
      <SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county · 305 km" score={83.6} />
    );
    expect(container.querySelector('.search-match-row-score-value')?.textContent).toBe('84');
  });

  it('gives the low band light ink rather than the dark ink every other band uses', () => {
    const low = render(<SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county" score={10} />);
    expect(pill(low.container).style.color).toBe('rgb(255, 253, 248)');
    low.unmount();

    const mid = render(<SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county" score={70} />);
    expect(pill(mid.container).style.color).toBe('rgb(35, 27, 16)');
  });

  it('fills the pill from the score ramp variable, not a literal colour', () => {
    const { container } = render(
      <SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county" score={70} />
    );
    expect(pill(container).style.background).toBe('var(--color-score-3)');
  });

  it('renders a real button when onClick is given', () => {
    const { container } = render(
      <SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county" score={84} onClick={() => {}} />
    );
    expect(container.querySelector('button.search-match-row')).not.toBeNull();
  });

  it('renders a plain, non-button element when onClick is omitted', () => {
    const { container } = render(
      <SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county" score={84} />
    );
    expect(container.querySelector('button')).toBeNull();
    const root = container.querySelector('.search-match-row');
    expect(root?.tagName).toBe('DIV');
    expect(root?.getAttribute('role')).toBe('group');
  });

  it('composes name, region and score into one accessible name', () => {
    const { container } = render(
      <SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county · 305 km · 3h 20m" score={84} />
    );
    const label = container.querySelector('.search-match-row')?.getAttribute('aria-label');
    expect(label).toBe('Palanga, Klaipėda county · 305 km · 3h 20m, sun score 84');
  });

  it('renders no score pill when score is omitted', () => {
    const { container } = render(
      <SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county · 305 km" />
    );
    expect(pill(container)).toBeNull();
    expect(container.querySelector('.search-match-row-score-value')).toBeNull();
  });

  it('drops the score fragment from the accessible name when score is omitted', () => {
    const { container } = render(
      <SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county · 305 km" />
    );
    const label = container.querySelector('.search-match-row')?.getAttribute('aria-label');
    expect(label).toBe('Palanga, Klaipėda county · 305 km');
  });

  it('still renders as a real button when scoreless and onClick is given', () => {
    const { container } = render(
      <SearchMatchRow icon={MapPin} name="Palanga" region="Klaipėda county" onClick={() => {}} />
    );
    expect(container.querySelector('button.search-match-row')).not.toBeNull();
  });
});
