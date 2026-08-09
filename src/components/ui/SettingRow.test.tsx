// @vitest-environment jsdom
import { BookUser } from 'lucide-react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingRow } from './SettingRow';

afterEach(cleanup);

describe('SettingRow', () => {
  it('renders a button when onClick alone is given', () => {
    render(<SettingRow icon={BookUser} label="Passport" value="United Kingdom" onClick={() => {}} />);
    expect(screen.getByRole('button', { name: /passport/i })).not.toBeNull();
  });

  it('renders a non-button when trailing is given, even with onClick', () => {
    render(
      <SettingRow
        icon={BookUser}
        label="Appearance"
        trailing={<span>Light/Dark/Auto</span>}
        onClick={() => {}}
      />,
    );
    expect(screen.queryByRole('button', { name: /appearance/i })).toBeNull();
    expect(screen.getByText('Light/Dark/Auto')).not.toBeNull();
  });

  it('shows the value when given', () => {
    render(<SettingRow icon={BookUser} label="Currency" value="GBP" onClick={() => {}} />);
    expect(screen.getByText('GBP')).not.toBeNull();
  });

  it('omits the value when not given', () => {
    const { container } = render(<SettingRow icon={BookUser} label="Countries to skip" onClick={() => {}} />);
    expect(container.querySelector('.setting-row-value')).toBeNull();
  });

  it('shows the chevron only in the button case', () => {
    const button = render(<SettingRow icon={BookUser} label="Passport" onClick={() => {}} />);
    expect(button.container.querySelector('.setting-row-chevron')).not.toBeNull();
    button.unmount();

    const staticRow = render(<SettingRow icon={BookUser} label="Appearance" trailing={<span>Auto</span>} />);
    expect(staticRow.container.querySelector('.setting-row-chevron')).toBeNull();
  });
});
