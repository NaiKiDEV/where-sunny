import { Flower2, Wind } from 'lucide-react';
import { useState } from 'react';
import {
  aqiBand,
  type AirDaySummary,
  type AqiBand,
  type DominantPollen,
} from '../../core/air/airQuality';
import type { LatLon } from '../../core/types';
import { useAirQuality } from '../../hooks/useAirQuality';
import { dayLabel } from '../../lib/format';
import { DetailFactRow } from '../ui/DetailFactRow';

const AQI_BAND_LABEL: Record<AqiBand, string> = {
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
  'very poor': 'Very poor',
};

interface AirQualityNoteProps {
  /** Where to sample air quality (a Place works - it extends LatLon). */
  coords: LatLon | null;
  /** The day currently selected in the detail view (YYYY-MM-DD). */
  activeDate: string;
  /** Every date in the forecast window (YYYY-MM-DD). */
  windowDates: string[];
}

const POLLEN_NOUN: Record<DominantPollen['kind'], string> = {
  birch: 'Birch',
  grass: 'Grass',
  olive: 'Olive',
  ragweed: 'Ragweed',
};

/**
 * US AQI cut-offs (0-500 scale) folded onto the app's four words, so one air
 * vocabulary covers the whole map: good = EPA "good", fair = "moderate", poor =
 * "unhealthy for sensitive groups", very poor = "unhealthy" and worse. Applying
 * aqiBand's European boundaries (20/60/80) to a US number would call a
 * perfectly ordinary AQI 62 "poor".
 */
const US_AQI_GOOD_MAX = 50;
const US_AQI_FAIR_MAX = 100;
const US_AQI_POOR_MAX = 150;

function usAqiBand(aqi: number): AqiBand {
  if (aqi <= US_AQI_GOOD_MAX) return 'good';
  if (aqi <= US_AQI_FAIR_MAX) return 'fair';
  if (aqi <= US_AQI_POOR_MAX) return 'poor';
  return 'very poor';
}

interface DayAqi {
  band: AqiBand;
  value: number;
  /** Which index the number is on - the two scales are not comparable. */
  scale: 'european' | 'us';
}

/**
 * European AQI wins where it exists, US AQI covers the rest.
 *
 * VERIFIED AGAINST THE LIVE API (2026-08-01), because the obvious assumption is
 * wrong: Open-Meteo returns a non-null `european_aqi` for every coordinate on
 * Earth, not only for CAMS-Europe (Las Vegas 61, Delhi 78, Sydney 24, Tokyo
 * 82 - all alongside a US value that bands differently). Pollen really is
 * Europe-only; the AQI is not.
 *
 * So this fallback fires only where the series is genuinely absent, and
 * "show the index travellers outside Europe recognise" still needs a
 * geography test the codebase does not have yet - see the note in
 * AirQualityNote's own doc comment for the one place to add it.
 */
function aqiOf(day: AirDaySummary): DayAqi | null {
  if (day.maxEuropeanAqi !== null) {
    return { band: aqiBand(day.maxEuropeanAqi), value: day.maxEuropeanAqi, scale: 'european' };
  }
  if (day.maxUsAqi !== null) {
    return { band: usAqiBand(day.maxUsAqi), value: day.maxUsAqi, scale: 'us' };
  }
  return null;
}

/** A day earns a mention when its air is worse than good or pollen is up. */
function isNoteworthy(day: AirDaySummary): boolean {
  const aqi = aqiOf(day);
  return (aqi !== null && aqi.band !== 'good') || day.dominantPollen !== undefined;
}

function bandClass(band: AqiBand): string {
  return `air-badge air-badge-${band.replace(' ', '-')}`;
}

function pollenClass(level: DominantPollen['level']): string {
  return `air-badge air-badge-pollen-${level}`;
}

/** "Good · AQI at 42" / "Birch pollen high" / both joined - the fact row's value. */
function airFactValue(day: AirDaySummary): string {
  const aqi = aqiOf(day);
  const parts = [
    aqi !== null ? `${AQI_BAND_LABEL[aqi.band]} · AQI at ${aqi.value}` : null,
    day.dominantPollen
      ? `${POLLEN_NOUN[day.dominantPollen.kind]} pollen ${day.dominantPollen.level}`
      : null,
  ].filter((part): part is string => part !== null);
  return parts.join(' · ');
}

function DayBadges({ day, showNumeric = false }: { day: AirDaySummary; showNumeric?: boolean }) {
  const aqi = aqiOf(day);
  return (
    <>
      {aqi !== null && (
        <span className={bandClass(aqi.band)}>
          {aqi.band}
          {showNumeric && (
            <>
              {' '}
              · <span className="air-badge-value">{aqi.value}</span>
            </>
          )}
        </span>
      )}
      {day.dominantPollen && (
        <span className={pollenClass(day.dominantPollen.level)}>
          <Flower2 size={12} strokeWidth={2} aria-hidden />
          {POLLEN_NOUN[day.dominantPollen.kind]} pollen {day.dominantPollen.level}
        </span>
      )}
    </>
  );
}

/**
 * Air quality + pollen caveat for the forecast window. Silence is the default:
 * renders nothing while loading, on error, without data, or when every day is
 * good air with no notable pollen - a warning is the feature (the same
 * philosophy as the dim-range hint). The row's value line leads with the
 * active day's own reading (or the first noteworthy day); expanding reveals
 * the per-day detail.
 *
 * TO FINISH "US AQI outside Europe": add an exported region test to
 * core/air/airQuality.ts (an ISO alpha-2 Europe set, or a coords predicate) and
 * make aqiOf below prefer `maxUsAqi` when it says the destination is outside
 * Europe. Everything else - the banding, the badge, the scale line - is already
 * here. It is not done inline because a 45-entry country set is domain data,
 * and this file is a formatter.
 */
export function AirQualityNote({ coords, activeDate, windowDates }: AirQualityNoteProps) {
  const { days, isLoading, isError } = useAirQuality(coords);
  const [isExpanded, setIsExpanded] = useState(false);

  // Supplementary info: degrade silently rather than showing spinners/errors.
  if (isLoading || isError) return null;

  const inWindow = new Set(windowDates);
  const windowDays = days.filter(
    (d) => inWindow.has(d.date) && (aqiOf(d) !== null || d.dominantPollen),
  );
  const noteworthy = windowDays.filter(isNoteworthy);
  if (noteworthy.length === 0) return null;
  // Numbers on the two indices are not interchangeable, so say which one the
  // reader is looking at - but only where it is not the European default.
  const isUsScale = windowDays.some((d) => aqiOf(d)?.scale === 'us');

  // Prefer the active day's own reading; fall back to the first noteworthy
  // day so the row always leads with a real signal, not a quiet one.
  const shownDay = noteworthy.find((d) => d.date === activeDate) ?? noteworthy[0];
  const dayHint = shownDay.date !== activeDate ? ` · ${dayLabel(shownDay.date)}` : '';
  const value = `${airFactValue(shownDay)}${dayHint}`;

  return (
    <>
      <DetailFactRow
        icon={Wind}
        label="Air quality"
        value={value}
        onClick={() => setIsExpanded((v) => !v)}
        expanded={isExpanded}
      />

      {isExpanded && isUsScale && (
        <p className="air-note-scale">Values are on the US AQI scale - no European index here.</p>
      )}

      {isExpanded && (
        <ul className="air-note-days">
          {windowDays.map((day) => {
            const isActive = day.date === activeDate;
            return (
              <li
                key={day.date}
                className={isActive ? 'air-note-day-row air-note-day-active' : 'air-note-day-row'}
              >
                <span className="air-note-day-label">{dayLabel(day.date)}</span>
                <span className="air-note-badges">
                  <DayBadges day={day} showNumeric />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
