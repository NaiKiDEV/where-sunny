// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CountryCalendar } from '../../hooks/useCountryCalendar';
import type { LongWeekend, PublicHoliday } from '../../core/calendar/holidays';
import type { Place } from '../../core/types';
import { CalendarNote } from './CalendarNote';

let calendar: CountryCalendar;

vi.mock('../../hooks/useCountryCalendar', () => ({
  useCountryCalendar: () => calendar,
}));
vi.mock('../../hooks/useLocalDate', () => ({
  useLocalDate: () => '2026-08-01',
}));

afterEach(cleanup);

const place: Place = {
  key: 'c1',
  kind: 'city',
  name: 'Palma',
  country: 'ES',
  countryCode: 'ES',
  lat: 39.57,
  lon: 2.65,
  population: 400000,
};

const range = { start: '2026-08-10', end: '2026-08-20' };

function holiday(overrides: Partial<PublicHoliday> = {}): PublicHoliday {
  return {
    date: '2026-08-15',
    localName: 'Asunción de la Virgen',
    name: 'Assumption Day',
    global: true,
    counties: null,
    types: ['Public'],
    ...overrides,
  };
}

function weekend(overrides: Partial<LongWeekend> = {}): LongWeekend {
  return {
    startDate: '2026-08-15',
    endDate: '2026-08-17',
    dayCount: 3,
    needBridgeDay: false,
    ...overrides,
  };
}

function setCalendar(holidays: PublicHoliday[], longWeekends: LongWeekend[]) {
  const holidaysByDate = new Map<string, PublicHoliday[]>();
  for (const h of holidays) holidaysByDate.set(h.date, [...(holidaysByDate.get(h.date) ?? []), h]);
  calendar = {
    code: 'ES',
    holidaysByDate,
    longWeekends,
    isLoading: false,
    isUnsupported: false,
  };
}

beforeEach(() => setCalendar([], []));

describe('CalendarNote', () => {
  it('renders nothing when the country has no relevant dates', () => {
    const { container } = render(<CalendarNote place={place} range={range} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when the country is unsupported', () => {
    setCalendar([holiday()], [weekend()]);
    calendar = { ...calendar, isUnsupported: true };
    const { container } = render(<CalendarNote place={place} range={range} />);
    expect(container.firstChild).toBeNull();
  });

  it('lists a holiday falling inside the travel span, with its own name', () => {
    setCalendar([holiday()], []);
    const { container } = render(<CalendarNote place={place} range={range} />);
    expect(screen.getByText('Asunción de la Virgen')).toBeTruthy();
    expect(screen.getByText('Public holiday · falls in your dates')).toBeTruthy();
    expect(container.querySelector('.cal-row-chip.is-highlighted')).not.toBeNull();
  });

  it('omits holidays outside the travel span', () => {
    setCalendar([holiday({ date: '2026-12-25', localName: 'Navidad' })], []);
    const { container } = render(<CalendarNote place={place} range={range} />);
    expect(container.firstChild).toBeNull();
  });

  it('marks a holiday only some subdivisions observe as regional', () => {
    setCalendar([holiday({ global: false })], []);
    render(<CalendarNote place={place} range={range} />);
    expect(screen.getByText('Regional holiday · falls in your dates')).toBeTruthy();
  });

  it('names the holiday a long weekend is built around', () => {
    setCalendar([holiday()], [weekend()]);
    render(<CalendarNote place={place} range={range} />);
    expect(screen.getByText('3 days off for Asunción de la Virgen')).toBeTruthy();
  });

  it('flags a long weekend that needs a bridge day', () => {
    setCalendar(
      [],
      [
        weekend({
          startDate: '2026-10-11',
          endDate: '2026-10-13',
          needBridgeDay: true,
        }),
      ],
    );
    render(<CalendarNote place={place} range={range} />);
    expect(screen.getByText('3 days off · needs a bridge day')).toBeTruthy();
  });

  it('falls back to the span length when the API omits dayCount', () => {
    setCalendar([], [weekend({ dayCount: 0 })]);
    render(<CalendarNote place={place} range={range} />);
    expect(screen.getByText('3 days off')).toBeTruthy();
  });

  it('caps the list at three holidays and two long weekends', () => {
    const holidays = ['2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14'].map((date) =>
      holiday({ date, localName: `Fiesta ${date}` }),
    );
    const weekends = [
      weekend({ startDate: '2026-08-15', endDate: '2026-08-17' }),
      weekend({ startDate: '2026-09-05', endDate: '2026-09-07' }),
      weekend({ startDate: '2026-10-11', endDate: '2026-10-13' }),
    ];
    setCalendar(holidays, weekends);
    const { container } = render(<CalendarNote place={place} range={range} />);
    expect(container.querySelectorAll('.cal-row-chip')).toHaveLength(5);
  });
});
