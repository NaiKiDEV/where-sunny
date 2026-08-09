// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MapPin } from 'lucide-react';
import { afterEach, describe, expect, it } from 'vitest';
import { ScreenHeader } from './ScreenHeader';

afterEach(cleanup);

describe('ScreenHeader', () => {
  it('renders the title at the default heading level', () => {
    render(<ScreenHeader title="Saturday 12 April" />);
    const heading = screen.getByText('Saturday 12 April');
    expect(heading.tagName).toBe('H2');
  });

  it('renders the title at a requested heading level', () => {
    render(<ScreenHeader title="Best days" headingLevel={1} />);
    expect(screen.getByText('Best days').tagName).toBe('H1');
  });

  it('omits the kicker when none is given', () => {
    const { container } = render(<ScreenHeader title="Watching" />);
    expect(container.querySelector('.screen-header-kicker')).toBeNull();
  });

  it('renders the kicker when given', () => {
    const { container } = render(
      <ScreenHeader title="Saturday 12 April" kicker="Within 90 min of Vilnius" />
    );
    expect(container.querySelector('.screen-header-kicker')?.textContent).toBe(
      'Within 90 min of Vilnius'
    );
  });

  it('omits the sub paragraph when none is given', () => {
    const { container } = render(<ScreenHeader title="Watching" />);
    expect(container.querySelector('.screen-header-sub')).toBeNull();
  });

  it('renders the sub paragraph when given', () => {
    const { container } = render(<ScreenHeader title="Watching" sub="One question, not two." />);
    expect(container.querySelector('.screen-header-sub')?.textContent).toBe(
      'One question, not two.'
    );
  });

  it('omits the grabber when not requested', () => {
    const { container } = render(<ScreenHeader title="Watching" />);
    expect(container.querySelector('.screen-header-grabber-row')).toBeNull();
  });

  it('renders an aria-hidden grabber when requested', () => {
    const { container } = render(<ScreenHeader title="Watching" grabber />);
    const row = container.querySelector('.screen-header-grabber-row');
    expect(row).not.toBeNull();
    expect(row?.getAttribute('aria-hidden')).toBe('true');
  });

  it('omits the trailing group when there is neither meta nor action', () => {
    const { container } = render(<ScreenHeader title="Watching" />);
    expect(container.querySelector('.screen-header-trailing')).toBeNull();
  });

  it('renders the trailing group with only meta when no action is given', () => {
    const { container } = render(<ScreenHeader title="Saturday 12 April" meta="42 places" />);
    expect(container.querySelector('.screen-header-trailing')).not.toBeNull();
    expect(screen.getByText('42 places')).toBeTruthy();
    expect(container.querySelector('.screen-header-action')).toBeNull();
  });

  it('renders the trailing group with only an action when no meta is given', () => {
    const onClick = () => {};
    const { container } = render(
      <ScreenHeader title="Saturday 12 April" action={{ icon: MapPin, label: 'Change', onClick }} />
    );
    expect(container.querySelector('.screen-header-trailing')).not.toBeNull();
    expect(container.querySelector('.screen-header-meta')).toBeNull();
    expect(screen.getByRole('button', { name: 'Change' })).toBeTruthy();
  });

  it('fires the action onClick when the action button is pressed', () => {
    let clicked = false;
    render(
      <ScreenHeader
        title="Saturday 12 April"
        action={{ icon: MapPin, label: 'Change', onClick: () => (clicked = true) }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(clicked).toBe(true);
  });

  it('falls back to the visible label as the action accessible name', () => {
    render(
      <ScreenHeader
        title="Watching"
        action={{ icon: MapPin, label: 'Add', onClick: () => {} }}
      />
    );
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
  });

  it('prefers an explicit ariaLabel over the visible label for the action name', () => {
    render(
      <ScreenHeader
        title="Watching"
        action={{ icon: MapPin, label: 'Add', ariaLabel: 'Watch a place', onClick: () => {} }}
      />
    );
    expect(screen.getByRole('button', { name: 'Watch a place' })).toBeTruthy();
    expect(screen.getByText('Add')).toBeTruthy();
  });

  it('defaults to the compact size, with no large-tier class on the root', () => {
    const { container } = render(<ScreenHeader title="Saturday 12 April" />);
    expect(container.querySelector('.screen-header')?.classList.contains('screen-header--large')).toBe(
      false
    );
  });

  it('opts into the large tier when size="large" is requested', () => {
    const { container } = render(<ScreenHeader title="Best days" size="large" />);
    expect(container.querySelector('.screen-header')?.classList.contains('screen-header--large')).toBe(
      true
    );
  });
});
