// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SunHourStrip } from './SunHourStrip';

afterEach(cleanup);

function barCount(container: HTMLElement): number {
  return container.querySelectorAll('.sun-hour-strip-bar').length;
}

describe('SunHourStrip', () => {
  it('renders one bar per hour for a 14-hour daylight window', () => {
    const hours = Array.from({ length: 14 }, (_, i) => i * 5);
    const { container } = render(<SunHourStrip hours={hours} start="07:00" end="20:00" />);
    expect(barCount(container)).toBe(14);
  });

  it('renders one bar per hour for a full 24-hour day', () => {
    const hours = Array.from({ length: 24 }, (_, i) => i * 3);
    const { container } = render(<SunHourStrip hours={hours} start="00:00" end="23:00" />);
    expect(barCount(container)).toBe(24);
  });

  it('renders the window label when one is given', () => {
    const { getByText } = render(
      <SunHourStrip hours={[10, 20, 30]} start="07:00" end="20:00" window="clear 10:00 - 18:00" />,
    );
    expect(getByText('clear 10:00 - 18:00')).toBeTruthy();
  });

  it('omits the window label entirely when none is given', () => {
    const { container } = render(<SunHourStrip hours={[10, 20, 30]} start="07:00" end="20:00" />);
    expect(container.querySelector('.sun-hour-strip-window')).toBeNull();
  });

  it('always renders the start and end labels', () => {
    const { getByText } = render(<SunHourStrip hours={[10, 20, 30]} start="07:00" end="20:00" />);
    expect(getByText('07:00')).toBeTruthy();
    expect(getByText('20:00')).toBeTruthy();
  });

  it('exposes a single accessible name on the bar row when ariaLabel is given', () => {
    const { container } = render(
      <SunHourStrip hours={[10, 20, 30]} start="07:00" end="20:00" ariaLabel="Sun hours 07:00 to 20:00" />,
    );
    const row = container.querySelector('.sun-hour-strip-bars') as HTMLElement;
    expect(row.getAttribute('role')).toBe('img');
    expect(row.getAttribute('aria-label')).toBe('Sun hours 07:00 to 20:00');
    expect(row.hasAttribute('aria-hidden')).toBe(false);
  });

  it('hides the bar row from assistive tech when no ariaLabel is given', () => {
    const { container } = render(<SunHourStrip hours={[10, 20, 30]} start="07:00" end="20:00" />);
    const row = container.querySelector('.sun-hour-strip-bars') as HTMLElement;
    expect(row.hasAttribute('role')).toBe(false);
    expect(row.getAttribute('aria-hidden')).toBe('true');
  });
});
