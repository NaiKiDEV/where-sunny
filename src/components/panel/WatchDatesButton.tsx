import { CalendarClock } from 'lucide-react';
import { horizonStatus } from '../../core/dates/horizon';
import type { DateRange } from '../../core/dates/range';
import type { Place } from '../../core/types';
import { MAX_WATCHLIST, prunePastWatches, watchEntryId } from '../../core/watchlist/watchlist';
import { useLocalDate } from '../../hooks/useLocalDate';
import { formatWeekendDate } from '../../lib/format';
import { useAppStore } from '../../state/store';

interface WatchDatesButtonProps {
  place: Place;
  /** The span to follow - the user's current travel dates. */
  range: DateRange;
}

/**
 * "Tell me about Faro when 10-24 Aug is forecastable."
 *
 * A pin remembers a place; this remembers a place *for a span*, which is the
 * part nothing in the app held before. Deliberately absent whenever the span is
 * already fully forecast - there is nothing left to wait for, and a control
 * with no job is noise.
 */
export function WatchDatesButton({ place, range }: WatchDatesButtonProps) {
  const watchlist = useAppStore((s) => s.watchlist);
  const addWatch = useAppStore((s) => s.addWatch);
  const removeWatch = useAppStore((s) => s.removeWatch);
  const todayIso = useLocalDate();

  const status = horizonStatus(range, todayIso);
  if (status === 'within' || status === 'past') return null;

  const id = watchEntryId(place.key, range);
  const isFollowing = watchlist.some((entry) => entry.id === id);
  // addWatch declines silently at the cap, so the state has to be visible on the
  // control itself rather than leaving a tap with no result (§8).
  const isFull = !isFollowing && prunePastWatches(watchlist, todayIso).length >= MAX_WATCHLIST;
  const span = `${formatWeekendDate(range.start)} - ${formatWeekendDate(range.end)}`;

  const label = isFull ? 'Follow list full' : isFollowing ? 'Following' : 'Follow dates';
  // Every accessible name leads with the visible label (WCAG 2.5.3): a voice
  // user saying "follow dates" has to match the control they can see, which is
  // why DayChip spells its own chip text out before the rest of its label.
  const description = isFull
    ? `Follow list full - already following ${MAX_WATCHLIST} spans, dismiss one first`
    : isFollowing
      ? `Following ${place.name} for ${span}`
      : `Follow dates - ${place.name}, ${span}`;

  return (
    <button
      type="button"
      className={`pill touch-target watch-dates${isFollowing ? ' is-active' : ''}`}
      aria-pressed={isFollowing}
      aria-label={description}
      title={
        isFollowing || isFull
          ? description
          : `Show ${place.name} again when ${span} enters forecast range`
      }
      disabled={isFull}
      onClick={() => (isFollowing ? removeWatch(id) : addWatch(place, range))}
    >
      <CalendarClock size={15} strokeWidth={2} aria-hidden />
      {label}
    </button>
  );
}
