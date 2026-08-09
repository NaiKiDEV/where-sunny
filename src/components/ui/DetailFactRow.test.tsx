// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { Waves } from 'lucide-react';
import { afterEach, describe, expect, it } from 'vitest';
import { DetailFactRow } from './DetailFactRow';

afterEach(cleanup);

describe('DetailFactRow', () => {
  it('renders a plain, non-interactive row when no onClick is given', () => {
    const { container } = render(<DetailFactRow icon={Waves} label="Sea" value="22° · calm" />);
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('.fact-row')).not.toBeNull();
    expect(screen.getByText('Sea')).toBeTruthy();
    expect(screen.getByText('22° · calm')).toBeTruthy();
  });

  it('renders no chevron when no onClick is given', () => {
    const { container } = render(<DetailFactRow icon={Waves} label="Sea" value="22°" />);
    expect(container.querySelector('.fact-row-chevron')).toBeNull();
  });

  it('renders a button carrying aria-expanded when onClick is given', () => {
    const { container } = render(
      <DetailFactRow icon={Waves} label="Sea" value="22°" expanded={false} onClick={() => {}} />,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the collapsed chevron when not expanded', () => {
    const { container } = render(
      <DetailFactRow icon={Waves} label="Sea" value="22°" expanded={false} onClick={() => {}} />,
    );
    expect(container.querySelector('.lucide-chevron-right')).not.toBeNull();
    expect(container.querySelector('.lucide-chevron-up')).toBeNull();
  });

  it('drops the value text wrapper when stacked, so a list can sit under the label', () => {
    const { container } = render(
      <DetailFactRow
        icon={Waves}
        label="Local calendar"
        value={<dl className="cal-list" />}
        stacked
      />,
    );
    expect(container.querySelector('.fact-row.is-stacked')).not.toBeNull();
    expect(container.querySelector('.fact-row-value')).toBeNull();
    expect(container.querySelector('.fact-row-body > .cal-list')).not.toBeNull();
  });

  it('shows the expanded chevron when expanded', () => {
    const { container } = render(
      <DetailFactRow icon={Waves} label="Sea" value="22°" expanded={true} onClick={() => {}} />,
    );
    expect(container.querySelector('.lucide-chevron-up')).not.toBeNull();
    expect(container.querySelector('.lucide-chevron-right')).toBeNull();
  });
});
