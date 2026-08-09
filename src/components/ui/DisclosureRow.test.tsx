// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { Gauge } from 'lucide-react';
import { afterEach, describe, expect, it } from 'vitest';
import { DisclosureRow } from './DisclosureRow';

afterEach(cleanup);

describe('DisclosureRow', () => {
  it('renders the preview line when one is given', () => {
    render(<DisclosureRow icon={Gauge} label="Why this score" preview="Cloud 8% · rain 0 mm" />);
    expect(screen.getByText('Cloud 8% · rain 0 mm')).toBeTruthy();
  });

  it('omits the preview line when none is given', () => {
    const { container } = render(<DisclosureRow icon={Gauge} label="Why this score" />);
    expect(container.querySelector('.disclosure-row-preview')).toBeNull();
  });

  it('shows the collapsed chevron and aria-expanded=false when not expanded', () => {
    const { container } = render(
      <DisclosureRow icon={Gauge} label="Why this score" expanded={false} />
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('.lucide-chevron-right')).not.toBeNull();
    expect(container.querySelector('.lucide-chevron-up')).toBeNull();
  });

  it('shows the expanded chevron and aria-expanded=true when expanded', () => {
    const { container } = render(
      <DisclosureRow icon={Gauge} label="Why this score" expanded={true} />
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('.lucide-chevron-up')).not.toBeNull();
    expect(container.querySelector('.lucide-chevron-right')).toBeNull();
  });

  it('omits aria-expanded entirely when expanded is not provided', () => {
    const { container } = render(<DisclosureRow icon={Gauge} label="Why this score" />);
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.hasAttribute('aria-expanded')).toBe(false);
  });
});
