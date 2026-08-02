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

/**
 * The payoff for following a span: one line, on a later visit, once the dates
 * the user asked about have entered the forecast horizon.
 *
 * Strictly one entry - the earliest - and strictly one line. This surface earns
 * its place by almost never appearing; a stack of reminders would be exactly
 * the nagging thing the app does not do. Dismissing drops the follow, because
 * delivering this line is the entire job of the entry.
 */
export function WatchlistNote() {
  const watchlist = useAppStore((s) => s.watchlist);
  const pruneWatchlist = useAppStore((s) => s.pruneWatchlist);
  const removeWatch = useAppStore((s) => s.removeWatch);
  const setDateRange = useAppStore((s) => s.setDateRange);
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);
  const comfort = useAppStore((s) => s.comfort);
  const todayIso = useLocalDate();

  // Spans that finished while the app was closed are dead weight against the
  // cap; todayIso in the deps re-runs it at local midnight, not just on mount.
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
  // The user asked days ago, not now - so this is bonus tier: no loading line,
  // no error line, the note simply appears when it has something to say.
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
        // No aria-label: the visible sentence is the accessible name, so it can
        // never drift from what a voice user reads off the screen (WCAG 2.5.3).
        // The title supplies what the tap does, as a description.
        title={`Open ${watched.place.name} for ${span}`}
        // Opening the place without moving the travel span would show it for
        // whatever dates happen to be picked, which is not what was followed.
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
