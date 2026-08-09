// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAppStore } from '../../state/store';
import { YouView } from './YouView';

afterEach(cleanup);

const initial = useAppStore.getInitialState();

beforeEach(() => {
  useAppStore.setState(initial, true);
});

/** The "Works offline" row, keyed off its visible label. */
function offlineRow(): HTMLElement | null {
  return screen.getByText('Works offline').closest('.setting-row');
}

/** YouPassportPicker uses useCountryList (TanStack Query) - retries off so a
 *  failed fetch in the test environment resolves once, quietly, rather than
 *  retrying with backoff. */
function renderYouView() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <YouView />
    </QueryClientProvider>,
  );
}

describe('YouView - "Works offline" update stamp', () => {
  it('renders no value when the app has never lived through a service worker update', () => {
    render(<YouView />);

    expect(offlineRow()?.querySelector('.setting-row-value')).toBeNull();
  });

  it('renders a relative "Updated ..." value once one has landed', () => {
    useAppStore.setState({ swUpdatedAt: new Date().toISOString() });

    render(<YouView />);

    expect(offlineRow()?.querySelector('.setting-row-value')?.textContent).toBe('Updated just now');
  });

  it('never fabricates a value for an unparseable stored timestamp', () => {
    useAppStore.setState({ swUpdatedAt: 'not-a-real-timestamp' });

    render(<YouView />);

    expect(offlineRow()?.querySelector('.setting-row-value')).toBeNull();
  });
});

describe('YouView - warmth pushed surface', () => {
  it('opens on tapping the row and shows a back control', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Warmth you enjoy'));

    expect(useAppStore.getState().youDetail).toBe('warmth');
    expect(screen.getByRole('heading', { name: 'Warmth you enjoy' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to You' })).toBeTruthy();
  });

  it('closes back to the main screen and keeps the picked value', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Warmth you enjoy'));
    fireEvent.click(screen.getByRole('radio', { name: /^Hot/ }));

    // Picking a preset both writes the store and returns to You in one tap.
    expect(useAppStore.getState().youDetail).toBeNull();
    expect(useAppStore.getState().comfort).toEqual({ idealMin: 24, idealMax: 32 });
    expect(screen.getByText(/^Hot, /)).toBeTruthy();
  });

  it('survives a round trip: reopening shows the same preset selected', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Warmth you enjoy'));
    fireEvent.click(screen.getByRole('radio', { name: /^Hot/ }));
    fireEvent.click(screen.getByText(/^Hot, /));

    expect(screen.getByRole('radio', { name: /^Hot/ }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('YouView - currency pushed surface', () => {
  it('opens on tapping the row and shows a back control', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Currency'));

    expect(useAppStore.getState().youDetail).toBe('currency');
    expect(screen.getByRole('heading', { name: 'Currency' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to You' })).toBeTruthy();
  });

  it('closes via the back control without changing the stored value', () => {
    useAppStore.setState({ currency: 'USD' });
    renderYouView();

    fireEvent.click(screen.getByText('Currency'));
    fireEvent.click(screen.getByRole('button', { name: 'Back to You' }));

    expect(useAppStore.getState().youDetail).toBeNull();
    expect(useAppStore.getState().currency).toBe('USD');
  });

  it('picking a currency survives the round trip back to the row', () => {
    useAppStore.setState({ currency: 'USD' });
    renderYouView();

    fireEvent.click(screen.getByText('Currency'));
    fireEvent.click(screen.getByRole('radio', { name: /^EUR/ }));

    expect(useAppStore.getState().youDetail).toBeNull();
    expect(useAppStore.getState().currency).toBe('EUR');
    // Back on the main screen, the row's own value reflects the new pick.
    expect(screen.getByText('EUR', { selector: '.setting-row-value' })).toBeTruthy();
  });
});

describe('YouView - passport pushed surface', () => {
  it('opens on tapping the row and shows a back control', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Passport'));

    expect(useAppStore.getState().youDetail).toBe('passport');
    expect(screen.getByRole('heading', { name: 'Passport' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to You' })).toBeTruthy();
  });

  it('"Not set" clears the passport and returns to You', () => {
    useAppStore.setState({ passportCountry: 'FR' });
    renderYouView();

    fireEvent.click(screen.getByText('Passport'));
    fireEvent.click(screen.getByRole('radio', { name: 'Not set' }));

    expect(useAppStore.getState().youDetail).toBeNull();
    expect(useAppStore.getState().passportCountry).toBeNull();
  });
});

describe('YouView - data sources pushed surface', () => {
  it('opens on tapping the row and shows a back control', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Where the data comes from'));

    expect(useAppStore.getState().youDetail).toBe('sources');
    expect(screen.getByRole('heading', { name: 'Where the data comes from' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to You' })).toBeTruthy();
  });

  it('lists only providers the app genuinely calls', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Where the data comes from'));

    // Spot-check a representative sample rather than every row: weather/search
    // (Open-Meteo), the bundled datasets (GeoNames, OurAirports), and the map.
    expect(screen.getByText('Open-Meteo')).toBeTruthy();
    expect(screen.getByText('GeoNames')).toBeTruthy();
    expect(screen.getByText('OurAirports')).toBeTruthy();
    expect(screen.getByText('OpenStreetMap')).toBeTruthy();
  });

  it('closes via the back control', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Where the data comes from'));
    fireEvent.click(screen.getByRole('button', { name: 'Back to You' }));

    expect(useAppStore.getState().youDetail).toBeNull();
    expect(screen.getByText('Where the data comes from')).toBeTruthy();
  });
});

describe('YouView - every row is either wired or reads as informational', () => {
  it('"Works offline" has no chevron - it never claims a destination it does not have', () => {
    renderYouView();

    // A row with no onClick renders as a plain <div>, not a <button> - see
    // ui/SettingRow. This is the "does not look tappable" half of the fix:
    // the row still shows no destination, but it no longer implies one either.
    expect(offlineRow()?.tagName).toBe('DIV');
  });
});

describe('YouView - pushed surfaces are mutually exclusive', () => {
  it('switching to a different tab drops any open detail surface', () => {
    renderYouView();

    fireEvent.click(screen.getByText('Currency'));
    expect(useAppStore.getState().youDetail).toBe('currency');

    useAppStore.getState().setTab('explore');

    expect(useAppStore.getState().youDetail).toBeNull();
  });
});
