import { useState } from 'react';
import { Waves } from 'lucide-react';
import {
  swimBand,
  waveComfort,
  type MarineDay,
  type SwimBand,
  type WaveComfort,
} from '../../core/marine/marine';
import { NOTABLE_TIDAL_RANGE_M, tidesForDay } from '../../core/marine/tides';
import type { Place } from '../../core/types';
import { useMarine } from '../../hooks/useMarine';
import {
  dayLabel,
  formatClock,
  formatSeaHeight,
  formatTemp,
  formatTempBare,
  type TempUnit,
  type UnitSystem,
} from '../../lib/format';
import { DetailFactRow } from '../ui/DetailFactRow';

const BAND_LABEL: Record<SwimBand, string> = {
  cold: 'Cold',
  fresh: 'Fresh',
  pleasant: 'Pleasant',
  warm: 'Warm',
};

const WAVE_LABEL: Record<WaveComfort, string> = {
  calm: 'Calm sea',
  moderate: 'Some waves',
  rough: 'Rough sea',
};

interface SeaConditionsProps {
  place: Place;
  /** The day currently selected in the detail view (YYYY-MM-DD). */
  activeDate: string;
  unit: TempUnit;
  system: UnitSystem;
}

function waveNote(day: MarineDay, system: UnitSystem): string | null {
  if (day.waveHeightMax === null) return null;
  return `${WAVE_LABEL[waveComfort(day.waveHeightMax)]} · ${formatSeaHeight(day.waveHeightMax, system)}`;
}

/**
 * Sea temperature and wave comfort for coastal places, from the Open-Meteo
 * Marine API. Renders nothing for inland places (the useMarine pre-filter plus
 * the API's null answer decide that), and degrades silently on errors - sea
 * data is a bonus, never a blocker. Expanding shows the full forecast window.
 * A quiet tide row (high/low times for the selected day) appears underneath
 * once the hourly sea-level series is in and the tidal range is worth showing;
 * the series rides useMarine's one request, never a second fetch.
 */
export function SeaConditions({ place, activeDate, unit, system }: SeaConditionsProps) {
  const { days, seaLevels, isLoading, isError } = useMarine(place);
  const [expanded, setExpanded] = useState(false);

  if (isLoading) {
    return <DetailFactRow icon={Waves} label="Sea" value="Checking sea conditions…" />;
  }

  // Inland (null), failed probe, or empty series: silence is the default.
  if (isError || !days) return null;

  const active =
    days.find((d) => d.date === activeDate && d.seaTempMax !== null) ??
    days.find((d) => d.seaTempMax !== null);
  if (!active || active.seaTempMax === null) return null;

  const band = swimBand(active.seaTempMax);
  const note = waveNote(active, system);
  // Tides only for the selected day itself - a fallback day's times would mislead.
  const tides = seaLevels ? tidesForDay(seaLevels, activeDate) : null;
  const canExpand = days.length > 1 || tides !== null;

  const dayHint = active.date !== activeDate ? ` · ${dayLabel(active.date)}` : '';
  const value = `${formatTemp(active.seaTempMax, unit)}${dayHint} · ${BAND_LABEL[band]}${note ? ` · ${note}` : ''}`;

  return (
    <>
      <DetailFactRow
        icon={Waves}
        label="Sea"
        value={value}
        onClick={canExpand ? () => setExpanded((v) => !v) : undefined}
        expanded={canExpand ? expanded : undefined}
      />

      {/* Inside the expansion, not under the collapsed row: the four rows in
          this section are one divided list, and a stray line between two of
          them broke the rhythm the hairlines exist to give. */}
      {expanded && tides && (
        <p className="sea-tides">
          High tide {tides.highs.map((h) => formatClock(h.time)).join(', ')} · low{' '}
          {tides.lows.map((l) => formatClock(l.time)).join(', ')}
          {tides.range >= NOTABLE_TIDAL_RANGE_M && (
            <span className="sea-tides-range"> · {formatSeaHeight(tides.range, system)} range</span>
          )}
        </p>
      )}

      {expanded && days.length > 1 && (
        <ul className="sea-days">
          {days.map((d) => (
            <li key={d.date} className={`sea-day${d.date === activeDate ? ' is-active' : ''}`}>
              <span className="sea-day-label">{dayLabel(d.date)}</span>
              {d.seaTempMax === null ? (
                <span className="sea-day-empty">no data</span>
              ) : (
                <>
                  <span className="sea-day-temp">{formatTempBare(d.seaTempMax, unit)}</span>
                  <span className={`sea-band sea-band-${swimBand(d.seaTempMax)}`}>
                    {BAND_LABEL[swimBand(d.seaTempMax)]}
                  </span>
                  {d.waveHeightMax !== null && (
                    <span className="sea-day-wave">{formatSeaHeight(d.waveHeightMax, system)}</span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
