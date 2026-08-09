// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RangeLadder, type RangeLadderStep } from './RangeLadder';

afterEach(cleanup);

const steps: RangeLadderStep[] = [
  { id: 'nearby', label: 'Nearby', reach: '50 km' },
  { id: 'day', label: 'Day trip', reach: '300 km' },
  { id: 'getaway', label: 'Getaway', reach: '1 000 km' },
];

describe('RangeLadder', () => {
  it('renders one radio per step, driven by the list rather than a fixed count', () => {
    render(<RangeLadder steps={steps} value="day" onChange={() => {}} ariaLabel="Travel range" />);
    expect(screen.getAllByRole('radio')).toHaveLength(steps.length);
  });

  it('marks aria-checked on the step matching value only', () => {
    render(<RangeLadder steps={steps} value="getaway" onChange={() => {}} ariaLabel="Travel range" />);

    expect(screen.getByRole('radio', { name: /nearby/i }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('radio', { name: /day trip/i }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('radio', { name: /getaway/i }).getAttribute('aria-checked')).toBe('true');
  });

  it('calls onChange with the clicked step id', () => {
    const onChange = (id: string) => calls.push(id);
    const calls: string[] = [];
    render(<RangeLadder steps={steps} value="nearby" onChange={onChange} ariaLabel="Travel range" />);

    fireEvent.click(screen.getByRole('radio', { name: /getaway/i }));

    expect(calls).toEqual(['getaway']);
  });

  it('renders the pre-formatted reach text as given, without reformatting it', () => {
    render(<RangeLadder steps={steps} value="day" onChange={() => {}} ariaLabel="Travel range" />);
    expect(screen.getByText('1 000 km')).not.toBeNull();
  });

  it('scrolls the newly selected step into view - jsdom stubs scrollIntoView, so this only proves it is called, not the geometry', () => {
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;

    const { rerender } = render(
      <RangeLadder steps={steps} value="nearby" onChange={() => {}} ariaLabel="Travel range" />,
    );
    scrollIntoView.mockClear();

    // A step can change with no click at all here - a desktop-width row
    // scrolls (range-ladder.css) rather than squeezing, so the newly active
    // step needs bringing on screen whatever changed `value`, keyboard
    // activation included.
    rerender(
      <RangeLadder steps={steps} value="getaway" onChange={() => {}} ariaLabel="Travel range" />,
    );

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });
});
