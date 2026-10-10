import { describe, expect, it } from 'vitest';
import { toLocalIsoDate } from '../core/scoring/window';
import type { LatLon, ScoredPlace } from '../core/types';
import {
  countryDisplayName,
  datedRowMeta,
  directionsUrl,
  formatDateRangeCompact,
  formatDistance,
  formatDriveTime,
  formatElevation,
  formatHour,
  formatNights,
  formatRainAmount,
  formatSeaHeight,
  formatSnowDepth,
  formatTemp,
  formatTempBare,
  formatWetHours,
  formatWind,
  heroSub,
  rowMeta,
  toDisplayTemp,
  tripDirectionsUrl,
} from './format';

describe('toDisplayTemp', () => {
  it('returns Celsius unchanged in Celsius mode', () => {
    expect(toDisplayTemp(20, 'c')).toBe(20);
    expect(toDisplayTemp(-5, 'c')).toBe(-5);
  });

  it('converts Celsius to Fahrenheit', () => {
    expect(toDisplayTemp(0, 'f')).toBe(32);
    expect(toDisplayTemp(100, 'f')).toBe(212);
    expect(toDisplayTemp(20, 'f')).toBe(68);
  });
});

describe('formatTemp', () => {
  it('rounds and appends a °C symbol in Celsius mode', () => {
    expect(formatTemp(20.4, 'c')).toBe('20°C');
    expect(formatTemp(20.6, 'c')).toBe('21°C');
  });

  it('converts, rounds, and appends a °F symbol in Fahrenheit mode', () => {
    expect(formatTemp(20, 'f')).toBe('68°F');
    expect(formatTemp(0, 'f')).toBe('32°F');
  });
});

describe('formatTempBare', () => {
  it('shows a degree symbol without the unit letter', () => {
    expect(formatTempBare(20, 'c')).toBe('20°');
    expect(formatTempBare(20, 'f')).toBe('68°');
  });
});

describe('formatDriveTime', () => {
  it('shows bare minutes under an hour', () => {
    expect(formatDriveTime(45)).toBe('45 min');
    expect(formatDriveTime(59)).toBe('59 min');
  });

  it('shows hours with zero-padded minutes from an hour up', () => {
    expect(formatDriveTime(60)).toBe('1 h');
    expect(formatDriveTime(100)).toBe('1 h 40 min');
    expect(formatDriveTime(185)).toBe('3 h 05 min');
  });
});

describe('formatDistance', () => {
  it('shows km with one decimal under 10, whole numbers above', () => {
    expect(formatDistance(0.4, 'metric')).toBe('< 1 km');
    expect(formatDistance(5.23, 'metric')).toBe('5.2 km');
    expect(formatDistance(128.6, 'metric')).toBe('129 km');
  });

  it('converts to miles with the same rounding rules', () => {
    expect(formatDistance(1.2, 'imperial')).toBe('< 1 mi');
    expect(formatDistance(8, 'imperial')).toBe('5.0 mi');
    expect(formatDistance(160.9344, 'imperial')).toBe('100 mi');
  });

  it('groups thousands with a comma regardless of the runtime locale', () => {
    expect(formatDistance(3000, 'metric')).toBe('3,000 km');
    expect(formatDistance(3000, 'imperial')).toBe('1,864 mi');
  });
});

describe('formatWind', () => {
  it('rounds km/h in metric', () => {
    expect(formatWind(19.6, 'metric')).toBe('20 km/h');
  });

  it('converts to mph in imperial', () => {
    expect(formatWind(32, 'imperial')).toBe('20 mph');
  });
});

describe('formatElevation', () => {
  it('shows whole metres in metric', () => {
    expect(formatElevation(957.4, 'metric')).toBe('957 m');
  });

  it('converts to whole feet in imperial', () => {
    expect(formatElevation(100, 'imperial')).toBe('328 ft');
  });

  it('groups thousands with a comma regardless of the runtime locale', () => {
    expect(formatElevation(3200, 'metric')).toBe('3,200 m');
  });
});

describe('formatSeaHeight', () => {
  it('keeps one decimal under 10', () => {
    expect(formatSeaHeight(0.42, 'metric')).toBe('0.4 m');
    expect(formatSeaHeight(0.4, 'imperial')).toBe('1.3 ft');
  });

  it('drops the decimal from 10 up', () => {
    expect(formatSeaHeight(16, 'metric')).toBe('16 m');
    expect(formatSeaHeight(16, 'imperial')).toBe('52 ft');
  });
});

describe('formatSnowDepth', () => {
  it('shows whole centimetres in metric', () => {
    expect(formatSnowDepth(35, 'metric')).toBe('35 cm');
  });

  it('converts to whole inches in imperial', () => {
    expect(formatSnowDepth(35, 'imperial')).toBe('14 in');
  });
});

describe('formatRainAmount', () => {
  it('keeps one decimal under 10 mm so a trace never reads as 0 mm', () => {
    expect(formatRainAmount(0.4, 'metric')).toBe('0.4 mm');
    expect(formatRainAmount(3.42, 'metric')).toBe('3.4 mm');
    expect(formatRainAmount(9.9, 'metric')).toBe('9.9 mm');
  });

  it('drops a trailing zero rather than showing "2.0 mm"', () => {
    expect(formatRainAmount(2, 'metric')).toBe('2 mm');
  });

  it('rounds to whole millimetres from 10 up', () => {
    expect(formatRainAmount(10, 'metric')).toBe('10 mm');
    expect(formatRainAmount(12.6, 'metric')).toBe('13 mm');
  });

  it('converts to inches with two decimals in imperial', () => {
    expect(formatRainAmount(25.4, 'imperial')).toBe('1.00 in');
    expect(formatRainAmount(12.7, 'imperial')).toBe('0.50 in');
    expect(formatRainAmount(2.5, 'imperial')).toBe('0.10 in');
  });

  it('keeps both inch decimals above 10, unlike the metric branch', () => {
    expect(formatRainAmount(254, 'imperial')).toBe('10.00 in');
  });
});

describe('formatWetHours', () => {
  it('keeps one decimal under an hour so a brief shower never reads as 0 h', () => {
    expect(formatWetHours(0.4)).toBe('0.4 h');
    expect(formatWetHours(0.9)).toBe('0.9 h');
  });

  it('rounds to whole hours from an hour up', () => {
    expect(formatWetHours(1)).toBe('1 h');
    expect(formatWetHours(1.4)).toBe('1 h');
    expect(formatWetHours(3.6)).toBe('4 h');
  });
});

describe('formatDateRangeCompact', () => {
  const jan2026 = new Date(2026, 0, 15);

  it('names a shared month once and joins the two days with a hyphen', () => {
    const out = formatDateRangeCompact({ start: '2026-08-10', end: '2026-08-24' }, jan2026);
    expect(out).toContain('10-24');
    expect(out.match(/Aug/g)).toHaveLength(1);
  });

  it('drops a leading zero from the opening day', () => {
    const out = formatDateRangeCompact({ start: '2026-08-03', end: '2026-08-09' }, jan2026);
    expect(out).toContain('3-9');
    expect(out).not.toContain('03');
  });

  it('names both months across a month boundary', () => {
    const out = formatDateRangeCompact({ start: '2026-08-28', end: '2026-09-03' }, jan2026);
    expect(out).toContain('Aug');
    expect(out).toContain('Sep');
    expect(out).toContain(' - ');
    expect(out).not.toContain('28-3');
  });

  it('shows one date for a single-day span', () => {
    const out = formatDateRangeCompact({ start: '2026-08-10', end: '2026-08-10' }, jan2026);
    expect(out).toContain('10');
    expect(out).toContain('Aug');
    expect(out).not.toContain('-');
  });

  it('omits the year while the span sits in the current one', () => {
    expect(formatDateRangeCompact({ start: '2026-08-10', end: '2026-08-24' }, jan2026)).not.toContain(
      '2026',
    );
  });

  it('adds the year once when the span sits in another one', () => {
    const out = formatDateRangeCompact({ start: '2027-08-10', end: '2027-08-24' }, jan2026);
    expect(out.match(/2027/g)).toHaveLength(1);
  });

  it('dates both ends when the span crosses new year', () => {
    const out = formatDateRangeCompact({ start: '2026-12-28', end: '2027-01-03' }, jan2026);
    expect(out).toContain('Dec');
    expect(out).toContain('2026');
    expect(out).toContain('Jan');
    expect(out).toContain('2027');
  });
});

describe('formatNights', () => {
  it('counts nights as the inclusive day count minus one', () => {
    expect(formatNights({ start: '2026-08-10', end: '2026-08-24' })).toBe('14 nights');
    expect(formatNights({ start: '2026-08-10', end: '2026-08-12' })).toBe('2 nights');
  });

  it('keeps the singular for a one-night span', () => {
    expect(formatNights({ start: '2026-08-10', end: '2026-08-11' })).toBe('1 night');
  });

  it('reports a single-day span as a day rather than zero nights', () => {
    expect(formatNights({ start: '2026-08-10', end: '2026-08-10' })).toBe('1 day');
  });

  it('counts across a month boundary', () => {
    expect(formatNights({ start: '2026-08-28', end: '2026-09-03' })).toBe('6 nights');
  });
});

function meridianChain(count: number): LatLon[] {
  return Array.from({ length: count }, (_, i) => ({ lat: 40 + i, lon: 10 }));
}

const MAPS_DIR = 'https://www.google.com/maps/dir/?api=1';

describe('directionsUrl', () => {
  it('builds the single-destination link', () => {
    expect(directionsUrl(38.7, -9.14)).toBe(`${MAPS_DIR}&destination=38.7,-9.14`);
  });
});

describe('tripDirectionsUrl', () => {
  it('keeps the visiting order: first point origin, last destination, rest waypoints', () => {
    const link = tripDirectionsUrl([
      { lat: 51.5, lon: -0.13 },
      { lat: 48.86, lon: 2.35 },
      { lat: 45.76, lon: 4.84 },
      { lat: 43.3, lon: 5.37 },
    ]);
    expect(link?.url).toBe(
      `${MAPS_DIR}&origin=51.5,-0.13&destination=43.3,5.37&waypoints=48.86,2.35%7C45.76,4.84&travelmode=driving`,
    );
    expect(link).toMatchObject({ includedPoints: 4, droppedPoints: 0, truncated: false });
  });

  it('omits the waypoints param entirely for a two-point chain', () => {
    const link = tripDirectionsUrl([
      { lat: 40, lon: 10 },
      { lat: 41, lon: 11 },
    ]);
    expect(link?.url).toBe(`${MAPS_DIR}&origin=40,10&destination=41,11&travelmode=driving`);
    expect(link?.includedPoints).toBe(2);
  });

  it('fills the 9-waypoint cap exactly without reporting truncation', () => {
    const link = tripDirectionsUrl(meridianChain(11));
    expect(link).toMatchObject({ includedPoints: 11, droppedPoints: 0, truncated: false });
    expect(link?.url).toContain('&origin=40,10&destination=50,10&');
    expect(link?.url.match(/%7C/g)).toHaveLength(8);
  });

  it('drops the tail past the cap and says how many did not make it', () => {
    const link = tripDirectionsUrl(meridianChain(15));
    expect(link).toMatchObject({ includedPoints: 11, droppedPoints: 4, truncated: true });
    expect(link?.url).toContain('&destination=50,10&');
    expect(link?.url).not.toContain('54,10');
  });

  it('formats coordinates to a fixed precision without trailing zeros', () => {
    const link = tripDirectionsUrl([
      { lat: 38.70712345, lon: -9.13659876 },
      { lat: 38.7, lon: -9 },
    ]);
    expect(link?.url).toContain('origin=38.707123,-9.136599');
    expect(link?.url).toContain('destination=38.7,-9');
  });

  it('never emits exponential notation for a near-zero coordinate', () => {
    const link = tripDirectionsUrl([
      { lat: 1e-7, lon: -1e-7 },
      { lat: 40, lon: 10 },
    ]);
    expect(link?.url).toContain('origin=0,0');
    expect(link?.url).not.toMatch(/e-/);
  });

  it('returns null for a chain too short to be a journey', () => {
    expect(tripDirectionsUrl([])).toBeNull();
    expect(tripDirectionsUrl([{ lat: 40, lon: 10 }])).toBeNull();
  });

  it('returns null rather than a broken link when a coordinate is unusable', () => {
    const ok = { lat: 40, lon: 10 };
    expect(tripDirectionsUrl([{ lat: Number.NaN, lon: 10 }, ok])).toBeNull();
    expect(tripDirectionsUrl([ok, { lat: 40, lon: Number.POSITIVE_INFINITY }])).toBeNull();
    expect(tripDirectionsUrl([ok, { lat: 91, lon: 10 }])).toBeNull();
    expect(tripDirectionsUrl([ok, { lat: 40, lon: 181 }])).toBeNull();
  });

  it('defaults to driving and accepts another travel mode', () => {
    const chain = meridianChain(3);
    expect(tripDirectionsUrl(chain)?.url).toContain('&travelmode=driving');
    expect(tripDirectionsUrl(chain, 'walking')?.url).toContain('&travelmode=walking');
  });
});

describe('countryDisplayName', () => {
  it('resolves an ISO code to its English name', () => {
    expect(countryDisplayName({ country: 'PT' })).toBe('Portugal');
    expect(countryDisplayName({ countryCode: 'ES', country: 'Spain' })).toBe('Spain');
  });

  it('passes a full geocoded name through', () => {
    expect(countryDisplayName({ country: 'Portugal' })).toBe('Portugal');
  });

  it('returns undefined when nothing resolves', () => {
    expect(countryDisplayName({})).toBeUndefined();
  });
});

describe('formatHour', () => {
  it('zero-pads the hour and appends :00', () => {
    expect(formatHour(0)).toBe('00:00');
    expect(formatHour(7)).toBe('07:00');
    expect(formatHour(21)).toBe('21:00');
  });
});

describe('scored place summaries', () => {
  const scored = {
    distanceKm: 128.6,
    best: { date: toLocalIsoDate(new Date()), sunshineDuration: 9 * 3600, tempMax: 21.4 },
  } as ScoredPlace;

  it('heroSub leads with the day, then sun hours and temperature', () => {
    expect(heroSub(scored, 'c')).toBe('Today · 9.0h sun · 21°C');
    expect(heroSub(scored, 'f')).toBe('Today · 9.0h sun · 71°F');
  });

  it('rowMeta lists sun hours, temperature and distance without a day', () => {
    expect(rowMeta(scored, 'c', 'metric')).toBe('9.0h sun · 21°C · 129 km');
    expect(rowMeta(scored, 'f', 'imperial')).toBe('9.0h sun · 71°F · 80 mi');
  });

  it('datedRowMeta prefixes rowMeta with the day', () => {
    expect(datedRowMeta(scored, 'c', 'metric')).toBe('Today · 9.0h sun · 21°C · 129 km');
  });
});
