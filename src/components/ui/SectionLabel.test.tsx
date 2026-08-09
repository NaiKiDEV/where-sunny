// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SectionLabel } from './SectionLabel';

afterEach(cleanup);

describe('SectionLabel - trailing slot', () => {
  it('renders no trailing element when given neither meta nor action', () => {
    const { container } = render(<SectionLabel text="Recent" />);
    expect(container.querySelector('.section-label-meta')).toBeNull();
    expect(container.querySelector('.section-label-action')).toBeNull();
  });

  it('renders meta as static text', () => {
    render(<SectionLabel text="Airports" meta="4 found" />);
    expect(screen.getByText('4 found')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders an action as a button that calls back on click', () => {
    const onClick = vi.fn();
    render(<SectionLabel text="Recent" action={{ label: 'Clear', onClick }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  // Only one thing fits in the slot, and a silent extra button would be a
  // keyboard stop with nothing visible behind it.
  it('drops the action when meta occupies the same slot', () => {
    render(<SectionLabel text="Recent" meta="2 places" action={{ label: 'Clear', onClick: vi.fn() }} />);
    expect(screen.getByText('2 places')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
