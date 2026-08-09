// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatePresetRow, type DatePreset } from './DatePresetRow';

afterEach(cleanup);

const presets: DatePreset[] = [
  { id: 'today', label: 'Today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'sat-12', label: 'Sat 12' },
  { id: 'next-week', label: 'Next week' },
];

describe('DatePresetRow', () => {
  it('renders one chip per preset in the list, not a fixed four', () => {
    const short = presets.slice(0, 2);
    render(<DatePresetRow presets={short} value={null} onChange={() => {}} ariaLabel="Dates" />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('marks the chip matching value as pressed and leaves the rest unpressed', () => {
    render(<DatePresetRow presets={presets} value="sat-12" onChange={() => {}} ariaLabel="Dates" />);
    expect(screen.getByRole('button', { name: 'Sat 12' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Today' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('selects none when value is null', () => {
    render(<DatePresetRow presets={presets} value={null} onChange={() => {}} ariaLabel="Dates" />);
    for (const preset of presets) {
      expect(screen.getByRole('button', { name: preset.label }).getAttribute('aria-pressed')).toBe('false');
    }
  });

  it('calls onChange with the clicked preset id', () => {
    const onChange = vi.fn();
    render(<DatePresetRow presets={presets} value={null} onChange={onChange} ariaLabel="Dates" />);
    screen.getByRole('button', { name: 'Tomorrow' }).click();
    expect(onChange).toHaveBeenCalledWith('tomorrow');
  });

  it('exposes the group with the given aria-label', () => {
    render(<DatePresetRow presets={presets} value={null} onChange={() => {}} ariaLabel="Travel dates" />);
    expect(screen.getByRole('group', { name: 'Travel dates' })).not.toBeNull();
  });
});
