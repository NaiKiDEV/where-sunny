import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, X } from 'lucide-react';
import { rankForecastWindows } from '../../core/outlook/rankWindows';
import {
  fetchDailyForecasts,
  FORECAST_DAYS,
  forecastDaysForRange,
} from '../../core/weather/openMeteo';
import { watchesInHorizon } from '../../core/watchlist/watchlist';
import { forecastQueryKey } from '../../hooks/forecastKeys';
import { useLocalDate } from '../../hooks/useLocalDate';
import { formatWeekendDate } from '../../lib/format';
import { useAppStore } from '../../state/store';

export function WatchlistNote() {
  const watchlist = useAppStore((s) => s.watchlist);
  const pruneWatchlist = useAppStore((s) => s.pruneWatchlist);
  const removeWatch = useAppStore((s) => s.removeWatch);
  const setDateRange = useAppStore((s) => s.setDateRange);
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);
  const comfort = useAppStore((s) => s.comfort);
  const todayIso = useLocalDate();

  useEffect(() => {
    pruneWatchlist();
  }, [pruneWatchlist, todayIso]);

  const watched = useMemo(
    () => watchesInHorizon(watchlist, todayIso)[0] ?? null,
    [watchlist, todayIso],
  );

  const forecastDays = watched ? forecastDaysForRange(watched.range, todayIso) : FORECAST_DAYS;
  const query = useQuery({
    queryKey: forecastQueryKey('watch-forecast', [watched?.id ?? null], forecastDays),
    enabled: watched !== null,
    queryFn: () =>
      fetchDailyForecasts([{ lat: watched!.place.lat, lon: watched!.place.lon }], {
        days: forecastDays,
      }),
  });

  if (!watched) return null;
  const days = query.data?.[0];
  if (!days || days.length === 0) return null;

  const ranking = rankForecastWindows(
    [{ key: watched.place.key, place: watched.place, days }],
    { startDate: watched.range.start, endDate: watched.range.end },
    comfort,
  );
  const best = ranking.entries[0]?.window ?? null;
  const { start, end } = watched.range;
  const span = `${formatWeekendDate(start)} - ${formatWeekendDate(end)}`;
  const verdict = best
    ? `${formatWeekendDate(best.startDate)} - ${formatWeekendDate(best.endDate)} looks best`
    : 'no stretch worth recommending yet';

  return (
    <section className="watch-note" aria-label="Dates you are following">
      <button
        type="button"
        className="watch-note-main touch-target"
        title={`Open ${watched.place.name} for ${span}`}
        onClick={() => {
          setDateRange(watched.range);
          setPreviewPlace(watched.place);
        }}
      >
        <CalendarClock size={16} strokeWidth={2} aria-hidden />
        <span className="watch-note-text">
          {watched.place.name} is in forecast range · {verdict}
        </span>
      </button>
      <button
        type="button"
        className="watch-note-dismiss touch-target"
        aria-label={`Dismiss - stop following ${watched.place.name} for ${span}`}
        title={`Stop following ${watched.place.name} for ${span}`}
        onClick={() => removeWatch(watched.id)}
      >
        <X size={15} strokeWidth={2} aria-hidden />
      </button>
    </section>
  );
}
