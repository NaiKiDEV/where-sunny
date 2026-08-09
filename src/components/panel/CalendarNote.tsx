import { CalendarHeart } from 'lucide-react';
import {
  holidaysInRange,
  upcomingLongWeekends,
  type LongWeekend,
  type PublicHoliday,
} from '../../core/calendar/holidays';
import { rangeLengthDays, type DateRange } from '../../core/dates/range';
import type { Place } from '../../core/types';
import { useCountryCalendar } from '../../hooks/useCountryCalendar';
import { useLocalDate } from '../../hooks/useLocalDate';
import { formatDayMonthRange } from '../../lib/format';
import { CalendarDateRow } from '../ui/CalendarDateRow';
import { DetailFactRow } from '../ui/DetailFactRow';

const MAX_HOLIDAYS = 3;
const MAX_LONG_WEEKENDS = 2;

interface CalendarNoteProps {
  place: Place;
  range: DateRange;
}

function holidayMeta(holiday: PublicHoliday): string {
  const kind = holiday.global ? 'Public holiday' : 'Regional holiday';
  return `${kind} · falls in your dates`;
}

function weekendMeta(weekend: LongWeekend, holidays: PublicHoliday[]): string {
  const days =
    weekend.dayCount > 0
      ? weekend.dayCount
      : rangeLengthDays({ start: weekend.startDate, end: weekend.endDate });
  const cause = holidaysInRange(holidays, weekend.startDate, weekend.endDate)[0];

  const parts = [cause ? `${days} days off for ${cause.localName}` : `${days} days off`];
  if (weekend.needBridgeDay) parts.push('needs a bridge day');
  return parts.join(' · ');
}

export function CalendarNote({ place, range }: CalendarNoteProps) {
  const { holidaysByDate, longWeekends, isUnsupported } = useCountryCalendar(place);
  const todayIso = useLocalDate();

  if (isUnsupported) return null;

  const allHolidays = [...holidaysByDate.values()].flat();
  const tripHolidays = holidaysInRange(allHolidays, range.start, range.end)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, MAX_HOLIDAYS);
  const nextWeekends = upcomingLongWeekends(longWeekends, todayIso, MAX_LONG_WEEKENDS);

  if (tripHolidays.length === 0 && nextWeekends.length === 0) return null;

  const list = (
    <dl className="cal-list">
      {tripHolidays.map((holiday) => (
        <CalendarDateRow
          key={`h-${holiday.date}-${holiday.localName}`}
          date={formatDayMonthRange({ start: holiday.date, end: holiday.date })}
          name={holiday.localName}
          meta={holidayMeta(holiday)}
          highlighted
        />
      ))}
      {nextWeekends.map((weekend) => (
        <CalendarDateRow
          key={`w-${weekend.startDate}`}
          date={formatDayMonthRange({ start: weekend.startDate, end: weekend.endDate })}
          name="Long weekend"
          meta={weekendMeta(weekend, allHolidays)}
        />
      ))}
    </dl>
  );

  return <DetailFactRow icon={CalendarHeart} label="Local calendar" value={list} stacked />;
}
