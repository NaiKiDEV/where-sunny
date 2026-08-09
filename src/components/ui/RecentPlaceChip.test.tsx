// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecentPlaceChip } from './RecentPlaceChip';

afterEach(cleanup);

function dotColor(container: HTMLElement): string {
  const dot = container.querySelector('.recent-place-chip-dot') as HTMLElement;
  return dot.style.getPropertyValue('--recent-place-chip-dot-color');
}

describe('RecentPlaceChip', () => {
  it('renders the place label', () => {
    render(<RecentPlaceChip label="Trakai" score={70} />);
    expect(screen.getByText('Trakai')).not.toBeNull();
  });

  it('drives the dot colour from the score ramp, not a fixed token', () => {
    const bright = render(<RecentPlaceChip label="Trakai" score={70} />);
    expect(dotColor(bright.container)).toBe('var(--color-score-3)');
    bright.unmount();

    const glorious = render(<RecentPlaceChip label="Nida" score={90} />);
    expect(dotColor(glorious.container)).toBe('var(--color-score-4)');
  });

  it('hides the dot from assistive tech and states the score on the button instead', () => {
    render(<RecentPlaceChip label="Kernavė" score={72} />);
    const button = screen.getByRole('button', { name: 'Kernavė, sun score 72, Bright' });
    const dot = button.querySelector('.recent-place-chip-dot') as HTMLElement;
    expect(dot.getAttribute('aria-hidden')).toBe('true');
  });

  it('calls onClick when pressed', () => {
    const onClick = vi.fn();
    render(<RecentPlaceChip label="Trakai" score={70} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is a real button element', () => {
    render(<RecentPlaceChip label="Trakai" score={70} />);
    const button = screen.getByRole('button') as HTMLButtonElement;
    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
  });

  it('renders no dot when score is omitted', () => {
    const { container } = render(<RecentPlaceChip label="Trakai" />);
    expect(container.querySelector('.recent-place-chip-dot')).toBeNull();
  });

  it('falls back to the plain label as the accessible name when score is omitted', () => {
    render(<RecentPlaceChip label="Trakai" />);
    expect(screen.getByRole('button', { name: 'Trakai' })).not.toBeNull();
  });

  it('calls onClick when pressed with no score', () => {
    const onClick = vi.fn();
    render(<RecentPlaceChip label="Trakai" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
