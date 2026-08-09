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
  arrivalHour: AheadHour | null;
  distanceKm: number | null;
  etaMinutes: number | null;
  arrivalClock: string | null;
  afterSunset: boolean;
}

export function ArrivalCard({
  stop,
  insight,
  arrivalHour,
  distanceKm,
  etaMinutes,
  arrivalClock,
  afterSunset,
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
