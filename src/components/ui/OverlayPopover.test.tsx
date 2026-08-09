// @vitest-environment jsdom
import { CloudRain, EyeOff, Radar, Sun } from 'lucide-react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OverlayPopover, type OverlayOption, type SegmentedOption } from './OverlayPopover';

afterEach(cleanup);

const options: OverlayOption[] = [
  { id: 'off', label: 'No overlay', hint: 'Just the map', icon: EyeOff },
  { id: 'sun', label: 'Sunshine', hint: 'Where the sun wins', icon: Sun },
  { id: 'rain', label: 'Cloud & rain', hint: 'Where it turns wet', icon: CloudRain },
  { id: 'radar', label: 'Live radar', hint: 'Rain falling right now', icon: Radar },
];

const styleOptions: SegmentedOption[] = [
  { id: 'field', label: 'Filled field' },
  { id: 'glow', label: 'Soft glow' },
];

describe('OverlayPopover', () => {
  it('renders one radio per option in the list, not a fixed four', () => {
    render(
      <OverlayPopover options={options.slice(0, 2)} value="off" onChange={() => {}} ariaLabel="Weather overlay" />,
    );
    expect(screen.getAllByRole('radio')).toHaveLength(2);
  });

  it('marks the option matching value as checked and leaves the rest unchecked', () => {
    render(<OverlayPopover options={options} value="sun" onChange={() => {}} ariaLabel="Weather overlay" />);
    expect(screen.getByRole('radio', { name: /sunshine/i }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: /no overlay/i }).getAttribute('aria-checked')).toBe('false');
  });

  it('calls onChange with the clicked option id', () => {
    const onChange = vi.fn();
    render(<OverlayPopover options={options} value="off" onChange={onChange} ariaLabel="Weather overlay" />);
    screen.getByRole('radio', { name: /live radar/i }).click();
    expect(onChange).toHaveBeenCalledWith('radar');
  });

  it('exposes the radiogroup with the given aria-label', () => {
    render(<OverlayPopover options={options} value="off" onChange={() => {}} ariaLabel="Weather overlay" />);
    expect(screen.getByRole('radiogroup', { name: 'Weather overlay' })).not.toBeNull();
  });

  it('omits the style row when styleOptions/onStyleChange are not given', () => {
    render(<OverlayPopover options={options} value="off" onChange={() => {}} ariaLabel="Weather overlay" />);
    expect(screen.queryByText('Style')).toBeNull();
  });

  it('shows the style row when styleOptions and onStyleChange are given', () => {
    render(
      <OverlayPopover
        options={options}
        value="sun"
        onChange={() => {}}
        ariaLabel="Weather overlay"
        styleOptions={styleOptions}
        styleValue="field"
        onStyleChange={() => {}}
      />,
    );
    expect(screen.getByText('Style')).not.toBeNull();
    expect(screen.getByRole('radio', { name: 'Filled field' }).getAttribute('aria-checked')).toBe('true');
  });

  it('omits the wind row when onWindChange is not given', () => {
    render(<OverlayPopover options={options} value="off" onChange={() => {}} ariaLabel="Weather overlay" />);
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('shows the wind row with a properly associated label when onWindChange is given', () => {
    render(
      <OverlayPopover
        options={options}
        value="off"
        onChange={() => {}}
        ariaLabel="Weather overlay"
        windOn={false}
        onWindChange={() => {}}
      />,
    );
    const switchEl = screen.getByRole('switch', { name: /rain movement/i });
    expect(switchEl.getAttribute('aria-checked')).toBe('false');
  });

  it('reports and toggles aria-checked on the wind switch', () => {
    const onWindChange = vi.fn();
    const { rerender } = render(
      <OverlayPopover
        options={options}
        value="off"
        onChange={() => {}}
        ariaLabel="Weather overlay"
        windOn={false}
        onWindChange={onWindChange}
      />,
    );

    const switchEl = screen.getByRole('switch');
    expect(switchEl.getAttribute('aria-checked')).toBe('false');

    switchEl.click();
    expect(onWindChange).toHaveBeenCalledWith(true);

    rerender(
      <OverlayPopover
        options={options}
        value="off"
        onChange={() => {}}
        ariaLabel="Weather overlay"
        windOn={true}
        onWindChange={onWindChange}
      />,
    );
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
  });
});
