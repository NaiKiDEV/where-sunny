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
  
  coords: LatLon | null;
  
  activeDate: string;
  
  windowDates: string[];
}

const POLLEN_NOUN: Record<DominantPollen['kind'], string> = {
  birch: 'Birch',
  grass: 'Grass',
  olive: 'Olive',
  ragweed: 'Ragweed',
};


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
  
  scale: 'european' | 'us';
}


function aqiOf(day: AirDaySummary): DayAqi | null {
  if (day.maxEuropeanAqi !== null) {
    return { band: aqiBand(day.maxEuropeanAqi), value: day.maxEuropeanAqi, scale: 'european' };
  }
  if (day.maxUsAqi !== null) {
    return { band: usAqiBand(day.maxUsAqi), value: day.maxUsAqi, scale: 'us' };
  }
  return null;
}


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


export function AirQualityNote({ coords, activeDate, windowDates }: AirQualityNoteProps) {
  const { days, isLoading, isError } = useAirQuality(coords);
  const [isExpanded, setIsExpanded] = useState(false);

  
  if (isLoading || isError) return null;

  const inWindow = new Set(windowDates);
  const windowDays = days.filter(
    (d) => inWindow.has(d.date) && (aqiOf(d) !== null || d.dominantPollen),
  );
  const noteworthy = windowDays.filter(isNoteworthy);
  if (noteworthy.length === 0) return null;
  
  
  const isUsScale = windowDays.some((d) => aqiOf(d)?.scale === 'us');

  
  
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
