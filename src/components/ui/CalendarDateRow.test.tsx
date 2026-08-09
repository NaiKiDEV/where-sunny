// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CalendarDateRow } from './CalendarDateRow';

afterEach(cleanup);

function renderRow(props: Parameters<typeof CalendarDateRow>[0]) {
  return render(
    <dl className="cal-list">
      <CalendarDateRow {...props} />
    </dl>,
  );
}

describe('CalendarDateRow', () => {
  it('renders the date, name and meta', () => {
    renderRow({ date: '15 Aug', name: 'Assumption Day', meta: 'Public holiday' });
    expect(screen.getByText('15 Aug')).toBeTruthy();
    expect(screen.getByText('Assumption Day')).toBeTruthy();
    expect(screen.getByText('Public holiday')).toBeTruthy();
  });

  it('pairs the date and its description as dt/dd, so the grid can column them', () => {
    const { container } = renderRow({
      date: '15 Aug',
      name: 'Assumption Day',
      meta: 'Public holiday',
    });
    expect(container.querySelector('dt.cal-row-chip')?.textContent).toBe('15 Aug');
    expect(container.querySelector('dd.cal-row-body')).not.toBeNull();
  });

  it('warms the chip only when highlighted', () => {
    const plain = renderRow({ date: '15-17 Aug', name: 'Long weekend', meta: '3 days off' });
    expect(plain.container.querySelector('.cal-row-chip.is-highlighted')).toBeNull();

    const warmed = renderRow({
      date: '15 Aug',
      name: 'Assumption Day',
      meta: 'Public holiday',
      highlighted: true,
    });
    expect(warmed.container.querySelector('.cal-row-chip.is-highlighted')).not.toBeNull();
  });
});
