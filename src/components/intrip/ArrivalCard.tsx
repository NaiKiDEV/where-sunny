import { Moon, Sunrise } from 'lucide-react';
import type { StopInsight } from '../../hooks/useTripPlan';
import type { TripStop } from '../../core/trip/trip';
import type { AheadHour } from '../../core/weather/hourly';
import { countryFlag, describeWeather, formatDistance, formatDriveTime, formatTemp } from '../../lib/format';
import { scoreColor, scoreTextColor } from '../../lib/scoreColor';
import { weatherVisual } from '../../lib/weatherIcon';
import { useAppStore } from '../../state/store';

interface ArrivalCardProps {
  stop: TripStop;
  insight: StopInsight | null;
  /** Hourly weather at the stop, at the estimated arrival hour. When present it
   * drives the condition line instead of the day's aggregate. */
  arrivalHour: AheadHour | null;
  distanceKm: number | null;
  /** Rough ETA in minutes from recent speed; null when unknown. */
  etaMinutes: number | null;
  /** Rough local clock time of arrival ("19:40"); null when ETA is unknown. */
  arrivalClock: string | null;
  afterSunset: boolean;
  /** Fraction of the current leg already covered (0-1); null when unknown. */
  legFraction: number | null;
  /** Name of the stop after this one, for a look-ahead; null if this is the last. */
  afterNextName: string | null;
  /** Straight-line distance remaining to the final stop, km; null when unknown. */
  remainingKm: number | null;
}

/**
 * The primary glance: what you are driving into. The condition line reflects the
 * estimated arrival hour (hourly) when available, falling back to the day's
 * summary; the score badge stays the day's Sunny Score. Distance, rough ETA, and
 * a peek at the rest of the trip round it out.
 */
export function ArrivalCard({
  stop,
  insight,
  arrivalHour,
  distanceKm,
  etaMinutes,
  arrivalClock,
  afterSunset,
  legFraction,
  afterNextName,
  remainingKm,
}: ArrivalCardProps) {
  const unit = useAppStore((s) => s.unit);
  const system = useAppStore((s) => s.unitSystem);
  const daily = insight?.plan.forecast ?? null;

  // Condition line: hourly arrival weather when we have it, else the day's summary.
  const code = arrivalHour ? arrivalHour.weatherCode : (daily?.weatherCode ?? null);
  const feels = arrivalHour ? arrivalHour.feelsLike : (daily?.apparentTempMax ?? daily?.tempMax);
  const weather = code !== null ? weatherVisual(code) : null;

  return (
    <section className="intrip-arrival" aria-label={`Arriving into ${stop.place.name}`}>
      {legFraction !== null && (
        <div className="intrip-leg-progress" aria-hidden>
          <span className="intrip-leg-fill" style={{ width: `${Math.round(legFraction * 100)}%` }} />
        </div>
      )}

      <p className="intrip-arrival-label">Arriving into</p>

      <div className="intrip-arrival-main">
        {daily && (
          <span
            className="intrip-arrival-score"
            style={{ background: scoreColor(daily.score), color: scoreTextColor(daily.score) }}
          >
            {daily.score}
          </span>
        )}
        <div className="intrip-arrival-head">
          <h2 className="intrip-arrival-name">
            {stop.place.name} <span className="place-flag">{countryFlag(stop.place.country)}</span>
          </h2>
          {weather && code !== null && (
            <p className="intrip-arrival-cond">
              <weather.Icon size={16} strokeWidth={2} color={weather.color} aria-hidden />
              {describeWeather(code)}
              {feels !== undefined && <> · feels {formatTemp(feels, unit)}</>}
            </p>
          )}
        </div>
      </div>

      <div className="intrip-arrival-meta">
        {distanceKm !== null && (
          <span className="intrip-arrival-eta">
            {formatDistance(distanceKm, system)}
            {etaMinutes !== null && (
              <>
                {' · ~'}
                {formatDriveTime(etaMinutes)}
                {arrivalClock && ` (${arrivalClock})`}
              </>
            )}
          </span>
        )}
        {insight?.sunrise && insight?.sunset && (
          <span className="intrip-arrival-sun">
            <Sunrise size={14} strokeWidth={2} aria-hidden /> {insight.sunrise}-{insight.sunset}
          </span>
        )}
        {afterSunset && (
          <span className="intrip-arrival-dark">
            <Moon size={14} strokeWidth={2} aria-hidden /> Arriving after dark
          </span>
        )}
      </div>

      {(afterNextName || remainingKm !== null) && (
        <p className="intrip-arrival-context">
          {afterNextName && <>Then {afterNextName}</>}
          {afterNextName && remainingKm !== null && ' · '}
          {remainingKm !== null && <>{formatDistance(remainingKm, system)} to the last stop</>}
        </p>
      )}
    </section>
  );
}
