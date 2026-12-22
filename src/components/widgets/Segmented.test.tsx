// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Segmented } from './Segmented';

afterEach(cleanup);

const OPTIONS = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'auto', label: 'Auto' },
];

function renderSegmented(onChange = vi.fn()) {
  render(<Segmented options={OPTIONS} value="dark" onChange={onChange} ariaLabel="Appearance" />);
  return { group: screen.getByRole('radiogroup'), onChange };
}

const option = (name: string) => screen.getByRole('radio', { name });

describe('Segmented', () => {
  it('pulls the indicator toward the pressed option and lets go on release', () => {
    const { group } = renderSegmented();

    fireEvent.pointerDown(option('Auto'), { button: 0 });
    expect(group.dataset.pull).toBe('right');
    fireEvent.pointerUp(option('Auto'));
    expect(group.dataset.pull).toBeUndefined();

    fireEvent.pointerDown(option('Light'), { button: 0 });
    expect(group.dataset.pull).toBe('left');
    fireEvent.pointerCancel(option('Light'));
    expect(group.dataset.pull).toBeUndefined();
  });

  it('does not pull when the selected option is pressed', () => {
    const { group } = renderSegmented();
    fireEvent.pointerDown(option('Dark'), { button: 0 });
    expect(group.dataset.pull).toBeUndefined();
  });

  it('reports the picked option', () => {
    const { onChange } = renderSegmented();
    fireEvent.click(option('Light'));
    expect(onChange).toHaveBeenCalledWith('light');
  });
});
