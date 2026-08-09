// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { WeekDayColumn } from './WeekDayColumn';

afterEach(cleanup);

describe('WeekDayColumn', () => {
  test('aria-pressed follows the selected prop', () => {
    const { rerender } = render(<WeekDayColumn day="Sat" date="12" score={88} selected={false} />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false');

    rerender(<WeekDayColumn day="Sat" date="12" score={88} selected={true} />);
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
  });

  test('accessible name carries day, date and score together', () => {
    render(<WeekDayColumn day="Sat" date="12" score={88} />);
    const button = screen.getByRole('button', { name: /Sat 12, sun score 88/i });
    expect(button).toBeTruthy();
  });

  test('renders the nested SunBar as a hidden shape, not a duplicate announcement', () => {
    render(<WeekDayColumn day="Sat" date="12" score={88} />);
    const button = screen.getByRole('button');
    const bar = button.querySelector('.sun-bar');
    expect(bar).not.toBeNull();
    expect(bar?.getAttribute('aria-hidden')).toBe('true');
    expect(button.querySelector('.sun-bar-fill')).not.toBeNull();
  });
});
