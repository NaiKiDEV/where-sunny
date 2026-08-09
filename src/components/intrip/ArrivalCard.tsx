import { Moon } from 'lucide-react';
import type { StopInsight } from '../../hooks/useTripPlan';
import type { TripStop } from '../../core/trip/trip';
import type { AheadHour } from '../../core/weather/hourly';
import { countryFlag, describeWeather, formatDistance, formatDriveTime, formatTemp } from '../../lib/format';
import { InsetNote } from '../ui/InsetNote';
import { ScoreSeal } from '../ui/ScoreSeal';
import { StatPair } from '../ui/StatPair';
import { useAppStore } from '../../state/store';

interface ArrivalCardProps {
  stop: TripStop;
  insight: StopInsight | null;
  /** Hourly weather at the stop, at the estimated arrival hour. When present it
   * drives the condition and temperature stats instead of the day's aggregate. */
  arrivalHour: AheadHour | null;
  distanceKm: number | null;
  /** Rough ETA in minutes from recent speed; deliberately approximate, never a
   * routed figure - always rendered with a leading "~" (see InTripView). */
  etaMinutes: number | null;
  /** Rough local clock time of arrival ("19:40"); null when ETA is unknown. */
  arrivalClock: string | null;
  afterSunset: boolean;
  /** Fraction of the current leg already covered (0-1); null when unknown. */
  legFraction: number | null;
}

/**
 * The primary glance: what you are driving into (design node Tt1xe's "Next
 * Stop" + "Arrival Conditions"). Condition, temperature and feels-like reflect
 * the estimated arrival hour when available, falling back to the day's
 * summary; the seal stays the day's Sunny Score. "Arriving after dark" is kept
 * as its own note below the stats - it doesn't have a stat of its own in the
 * design, but it is safety-relevant and was already surfaced before this
 * migration.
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
}: ArrivalCardProps) {
  const unit = useAppStore((s) => s.unit);
  const system = useAppStore((s) => s.unitSystem);
  const daily = insight?.plan.forecast ?? null;

  const code = arrivalHour ? arrivalHour.weatherCode : (daily?.weatherCode ?? null);
  const mainTemp = arrivalHour ? arrivalHour.temp : daily?.tempMax;
  const feels = arrivalHour ? arrivalHour.feelsLike : (daily?.apparentTempMax ?? daily?.tempMax);
  const hasConditions = (code !== null && mainTemp !== undefined) || feels !== undefined || Boolean(insight?.sunset);

  return (
    <section className="intrip-next-stop" aria-label={`Arriving into ${stop.place.name}`}>
      {legFraction !== null && (
        <div className="intrip-leg-progress" aria-hidden>
          <span className="intrip-leg-fill" style={{ width: `${Math.round(legFraction * 100)}%` }} />
        </div>
      )}

      <div className="intrip-next-row">
        <div className="intrip-next-body">
          <p className="intrip-next-label">
            NEXT STOP{distanceKm !== null && ` · ${formatDistance(distanceKm, system)}`}
          </p>
          <h2 className="intrip-next-name">
            {stop.place.name} <span className="place-flag">{countryFlag(stop.place.country)}</span>
          </h2>
          {etaMinutes !== null && arrivalClock && (
            <p className="intrip-next-eta">
              Arriving {arrivalClock} · ~{formatDriveTime(etaMinutes)} to go
            </p>
          )}
        </div>
        {daily && <ScoreSeal score={daily.score} />}
      </div>

      {hasConditions && (
        <div className="intrip-conditions">
          {code !== null && mainTemp !== undefined && (
            <StatPair
              className="intrip-stat"
              label="On arrival"
              value={`${describeWeather(code)} · ${formatTemp(mainTemp, unit)}`}
            />
          )}
          {feels !== undefined && (
            <StatPair className="intrip-stat" label="Feels like" value={formatTemp(feels, unit)} />
          )}
          {insight?.sunset && <StatPair className="intrip-stat" label="Sun sets" value={insight.sunset} />}
        </div>
      )}

      {afterSunset && (
        <InsetNote icon={Moon} className="intrip-inset-note">
          Arriving after dark
        </InsetNote>
      )}
    </section>
  );
}
