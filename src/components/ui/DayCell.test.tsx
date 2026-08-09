// @vitest-environment jsdom
import { createRef } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DayCell } from './DayCell';

afterEach(cleanup);

describe('DayCell', () => {
  it('reflects the selected state in aria-pressed', () => {
    render(<DayCell day="Sat" score={72} temp="28°" selected onClick={() => {}} />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
  });

  it('omits aria-pressed when selected is not given, matching Chip\'s convention', () => {
    render(<DayCell day="Sun" score={40} temp="21°" onClick={() => {}} />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBeNull();
  });

  it('names the button with day, score and temperature since the bar is a shape', () => {
    render(<DayCell day="Sat" score={72} temp="28°" onClick={() => {}} />);
    expect(screen.getByRole('button', { name: 'Sat, sun score 72, 28°' })).not.toBeNull();
  });

  it('forwards the ref to the underlying button, for the strip\'s roving tabindex', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<DayCell ref={ref} day="Mon" score={55} temp="19°" onClick={() => {}} />);
    expect(ref.current).toBeInstanceOf(HTMLButtonElement);
    expect(ref.current).toBe(screen.getByRole('button'));
  });

  // Convergence with the place-detail day strip (formerly a bespoke DayChip):
  // a cell inside a real tablist announces itself as a tab, not a toggle.
  it('renders role="tab" and aria-selected instead of aria-pressed when role is "tab"', () => {
    render(<DayCell day="Sat" score={72} temp="28°" role="tab" selected onClick={() => {}} />);
    const button = screen.getByRole('tab');
    expect(button.getAttribute('aria-selected')).toBe('true');
    expect(button.getAttribute('aria-pressed')).toBeNull();
  });

  it('reports aria-selected="false" for an unselected tab, never omitting it', () => {
    render(<DayCell day="Sun" score={40} temp="21°" role="tab" onClick={() => {}} />);
    expect(screen.getByRole('tab').getAttribute('aria-selected')).toBe('false');
  });

  it('applies is-window for a day inside the caller\'s chosen range', () => {
    render(<DayCell day="Mon" score={55} temp="19°" isInWindow onClick={() => {}} />);
    expect(screen.getByRole('button').className).toContain('is-window');
  });

  // Days 8-16 of the merged place-detail strip: a score, but no click and no
  // tab stop, since the rest of the surface has nothing to show for them.
  it('disabled cells cannot be clicked and carry no tabIndex', () => {
    const onClick = vi.fn();
    render(<DayCell day="Tue" score={30} temp="15°" disabled onClick={onClick} tabIndex={0} />);
    const button = screen.getByRole('button');
    expect(button).toHaveProperty('disabled', true);
    expect(button.getAttribute('tabindex')).toBeNull();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('lets a caller override the accessible name entirely', () => {
    render(
      <DayCell day="Wed" score={60} temp="22°" ariaLabel="Wed, Clear sky, 22°C, sun score 60" onClick={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Wed, Clear sky, 22°C, sun score 60' })).not.toBeNull();
  });
});
