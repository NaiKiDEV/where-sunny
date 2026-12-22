import { CalendarDays, CarFront, ChevronDown, ChevronUp, X } from 'lucide-react';
import { codeOf } from '../../core/bannedCountries';
import type { DriveLeg } from '../../core/routing/osrm';
import type { TripStop } from '../../core/trip/trip';
import type { Place } from '../../core/types';
import { useCountryCalendar } from '../../hooks/useCountryCalendar';
import type { StopInsight } from '../../hooks/useTripPlan';
import { dayLabel, formatDistance, formatDriveTime } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { StopCard } from '../ui/StopCard';
import { DayStepper } from './DayStepper';
import { TerrainTag } from './TerrainTag';
import { stopCardInfo } from './tripItineraryModel';

function StopHolidayFlag({ place, date }: { place: Place; date: string }) {
  const { holidaysByDate } = useCountryCalendar(place);
  if (!date) return null;
  const holidays = holidaysByDate.get(date) ?? [];
  if (holidays.length === 0) return null;
  return (
    <span className="trip-stop-holiday" title={holidays.map((h) => h.localName).join(', ')}>
      <CalendarDays size={13} strokeWidth={2} aria-hidden /> Holiday
    </span>
  );
}

function sunnierLabel(day: string): string {
  return day === 'Today' || day === 'Tomorrow'
    ? `Sunnier ${day.toLowerCase()}`
    : `Sunnier on ${day}`;
}

interface TripStopRowProps {
  number: number;
  stop: TripStop;
  legKm: number | null;
  driveLeg?: DriveLeg | null;
  insight?: StopInsight;
  stayUrl?: string;
  dayCount: number;
  dayStopCount: number;
  isFirstInDay: boolean;
  isLastInDay: boolean;
}

export function TripStopRow({
  number,
  stop,
  legKm,
  driveLeg,
  insight,
  stayUrl,
  dayCount,
  dayStopCount,
  isFirstInDay,
  isLastInDay,
}: TripStopRowProps) {
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);
  const removeFromTrip = useAppStore((s) => s.removeFromTrip);
  const moveTripStopWithinDay = useAppStore((s) => s.moveTripStopWithinDay);
  const system = useAppStore((s) => s.unitSystem);
  const unit = useAppStore((s) => s.unit);

  const { meta, score, betterElsewhere } = stopCardInfo(insight, unit);
  const plan = insight?.plan;
  const holidayDate = plan && !plan.beyondHorizon ? plan.assignedDate : undefined;
  const betterDate = betterElsewhere ? plan?.best?.date : undefined;

  return (
    <li className="trip-stop reveal">
      {legKm !== null && (
        <span className="trip-leg">
          <CarFront size={15} strokeWidth={2} aria-hidden />
          {driveLeg
            ? `${formatDriveTime(driveLeg.minutes)} · ${formatDistance(driveLeg.km, system)}`
            : formatDistance(legKm, system)}
        </span>
      )}
      <StopCard
        number={number}
        name={stop.place.name}
        country={codeOf(stop.place)}
        meta={meta}
        score={plan?.forecast && !plan.beyondHorizon ? score : null}
        onClick={() => setPreviewPlace(stop.place)}
      />
      <span className="trip-stop-actions">
        <DayStepper stop={stop} dayCount={dayCount} dayStopCount={dayStopCount} />
        {stayUrl && (
          <a className="trip-stop-stay" href={stayUrl} target="_blank" rel="noopener noreferrer">
            Find a stay ↗
          </a>
        )}
        <span className="trip-stop-buttons">
          {dayStopCount > 1 && (
            <>
              <button
                type="button"
                className="trip-icon-btn touch-target"
                aria-label={`Move ${stop.place.name} earlier in the day`}
                disabled={isFirstInDay}
                onClick={() => moveTripStopWithinDay(stop.placeKey, -1)}
              >
                <ChevronUp size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="trip-icon-btn touch-target"
                aria-label={`Move ${stop.place.name} later in the day`}
                disabled={isLastInDay}
                onClick={() => moveTripStopWithinDay(stop.placeKey, 1)}
              >
                <ChevronDown size={16} aria-hidden />
              </button>
            </>
          )}
          <button
            type="button"
            className="trip-icon-btn trip-icon-remove touch-target"
            aria-label={`Remove ${stop.place.name}`}
            onClick={() => removeFromTrip(stop.placeKey)}
          >
            <X size={16} aria-hidden />
          </button>
        </span>
      </span>
      <span className="trip-stop-badges">
        <TerrainTag elevation={stop.place.elevation} />
        {holidayDate !== undefined && <StopHolidayFlag place={stop.place} date={holidayDate} />}
        {betterDate !== undefined && (
          <span className="trip-stop-better">{sunnierLabel(dayLabel(betterDate))}</span>
        )}
      </span>
    </li>
  );
}
