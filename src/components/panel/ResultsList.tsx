import { useState } from 'react';
import { Star } from 'lucide-react';
import type { ScoredPlace } from '../../core/types';
import { TRAVEL_TIERS } from '../../core/candidates/tiers';
import { forecastHorizon, HORIZON_DAYS, horizonStatus } from '../../core/dates/horizon';
import { daysUntilRangeStart, rangeLengthDays, type DateRange } from '../../core/dates/range';
import { useLocalDate } from '../../hooks/useLocalDate';
import { useTravelDates } from '../../hooks/useTravelDates';
import { formatWeekendDate } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { HomeAnchor } from './HomeAnchor';
import { PlaceCard } from './PlaceCard';
import { RankedWindowsEntry } from './RankedWindowsView';
import { WatchlistNote } from './WatchlistNote';

const DIM_RANGE_SCORE = 35;
// Show a focused shortlist first; the long tail is one tap away. A 220-item
// list is overwhelming and, in the mobile drawer, near-impossible to scroll.
const SHORTLIST_LIMIT = 20;
// Below this the "which days" half of the question has no answer to give: the
// shortest window the ranker searches is two days.
const MIN_RANKABLE_DAYS = 2;

interface ResultsListProps {
  results: ScoredPlace[];
  pinnedScored: ScoredPlace[];
  home: ScoredPlace | null;
  isLoading: boolean;
  error: Error | null;
  onOpenRanking: () => void;
}

function LoadingSkeleton() {
  return (
    <div className="results-skeleton" aria-label="Loading forecasts">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="skeleton-card" />
      ))}
    </div>
  );
}

/** Jumps the travel span to the next 7 days - the escape hatch from a dim or
 *  unforecastable range. Writes the range itself, not the legacy preset: with a
 *  span set, setTimeWindow only moves the fallback and nothing visible changes. */
function NextWeekAction({ label }: { label: string }) {
  const setDateRangeFromPreset = useAppStore((s) => s.setDateRangeFromPreset);
  return (
    <button
      type="button"
      className="dim-hint-action"
      onClick={() => setDateRangeFromPreset('week')}
    >
      {label}
    </button>
  );
}

function DimRangeHint({ tier }: { tier: string }) {
  const setTier = useAppStore((s) => s.setTier);
  if (tier === 'flight') {
    return (
      <div className="dim-hint">
        Not much sun anywhere in reach right now - <NextWeekAction label="check the next 7 days" />.
      </div>
    );
  }
  const nextTier = tier === 'nearby' ? 'day' : tier === 'day' ? 'getaway' : 'flight';
  return (
    <div className="dim-hint">
      Not much sun in this range -{' '}
      <button type="button" className="dim-hint-action" onClick={() => setTier(nextTier)}>
        try {TRAVEL_TIERS[nextTier].label}
      </button>{' '}
      or <NextWeekAction label="the next 7 days" />.
    </div>
  );
}

/**
 * Dates the forecast cannot reach score nothing, so every list below would come
 * back empty with no way to tell that from a broken app. The user asked for
 * these dates, so the answer resolves visibly (DESIGN-LANGUAGE §8) - and it
 * says which dates a forecast does reach rather than apologising.
 */
function OutOfHorizonMessage({ range, todayIso }: { range: DateRange; todayIso: string }) {
  const isPast = range.end < todayIso;
  const horizonEnd = formatWeekendDate(forecastHorizon(todayIso).end);
  const startsIn = daysUntilRangeStart(range, todayIso);
  return (
    // One paragraph, not two: at the drawer's resting snap only the first few
    // lines are on screen, and the way out has to be one of them.
    <div className="panel-message">
      <strong>{isPast ? 'Those dates have passed.' : 'Too far out to forecast.'}</strong>
      {isPast ? (
        <p>
          Forecasts start today · pick new travel dates, or jump to{' '}
          <NextWeekAction label="the next 7 days" />.
        </p>
      ) : (
        <p>
          Forecasts reach {HORIZON_DAYS} days ahead, to {horizonEnd} · your dates start in{' '}
          {startsIn} days. Check back nearer the time, or look at{' '}
          <NextWeekAction label="the next 7 days" />.
        </p>
      )}
    </div>
  );
}

/** Honest hedging when only part of the trip is forecastable - the list below
 *  is ranked on that part alone, which is worth saying out loud. */
function PartialHorizonHint({
  range,
  todayIso,
  coveredDays,
}: {
  range: DateRange;
  todayIso: string;
  coveredDays: number;
}) {
  const horizon = forecastHorizon(todayIso);
  if (range.end > horizon.end) {
    return (
      <div className="dim-hint">
        Forecasts reach {formatWeekendDate(horizon.end)} - ranked on the first {coveredDays} of your{' '}
        {rangeLengthDays(range)} days. Check back nearer the time for the rest.
      </div>
    );
  }
  return (
    <div className="dim-hint">
      These dates started {formatWeekendDate(range.start)} - ranked on the {coveredDays}{' '}
      {coveredDays === 1 ? 'day' : 'days'} still ahead.
    </div>
  );
}

export function ResultsList({
  results,
  pinnedScored,
  home,
  isLoading,
  error,
  onOpenRanking,
}: ResultsListProps) {
  const tier = useAppStore((s) => s.tier);
  const openSearch = useAppStore((s) => s.openSearch);
  const pinned = useAppStore((s) => s.pinned);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const { range, dates } = useTravelDates(timeWindow);
  const todayIso = useLocalDate();
  const status = horizonStatus(range, todayIso);
  const hasPins = pinnedScored.length > 0;
  const [showAll, setShowAll] = useState(false);

  // A watched city already shows under Interests - don't list it twice.
  const pinnedKeys = new Set(pinned.map((p) => p.key));
  const rangeResults = results.filter((s) => !pinnedKeys.has(`p:${s.place.key}`));
  const visibleResults = showAll ? rangeResults : rangeResults.slice(0, SHORTLIST_LIMIT);
  const hiddenCount = rangeResults.length - visibleResults.length;

  if (error) {
    return (
      <div className="panel-message" role="alert">
        <strong>Couldn't load forecasts.</strong>
        <p>{error.message}</p>
        <p className="panel-message-hint">Check your connection - results refresh automatically.</p>
      </div>
    );
  }

  if (isLoading) return <LoadingSkeleton />;

  // Nothing in the span is forecastable, so home, pins and results are all empty
  // for one reason. Say it once instead of letting three sections read as bugs.
  if (status === 'past' || status === 'beyond') {
    return (
      <div className="results-list reveal-group">
        {/* A followed span maturing is exactly the news a user with
            unforecastable dates picked wants, so it outlives the early return. */}
        <WatchlistNote />
        <OutOfHorizonMessage range={range} todayIso={todayIso} />
      </div>
    );
  }

  const isDimRange = rangeResults.length > 0 && rangeResults[0].score < DIM_RANGE_SCORE;
  // The ranking compares places, so one place cannot be compared with itself.
  const canRank =
    rangeLengthDays(range) >= MIN_RANKABLE_DAYS && pinnedScored.length + rangeResults.length >= 2;

  return (
    // reveal-group: the list blocks (home anchor, section headers, place lists)
    // settle in with the capped stagger on first paint.
    <div className="results-list reveal-group">
      {home && <HomeAnchor home={home} best={results[0] ?? null} />}

      <WatchlistNote />

      {status === 'partial' && (
        <PartialHorizonHint range={range} todayIso={todayIso} coveredDays={dates.length} />
      )}

      {canRank && <RankedWindowsEntry range={range} onOpen={onOpenRanking} />}

      <div className="section-header">
        <span className="section-title">Interests</span>
        <button type="button" className="section-action" onClick={() => openSearch('explore')}>
          <Star size={14} strokeWidth={2} aria-hidden /> Watch a place
        </button>
      </div>
      {hasPins ? (
        <ol className="place-list place-list-pins">
          {pinnedScored.map((scored) => (
            <PlaceCard key={scored.place.key} scored={scored} />
          ))}
        </ol>
      ) : (
        // The header carries the "Watch a place" action, so it stays put with
        // nothing pinned - this line keeps it from heading a void (§8).
        <p className="section-empty">
          Nothing watched yet - watch a place to keep its forecast at the top.
        </p>
      )}

      <div className="section-header">
        <span className="section-title">Sunniest in range</span>
        {rangeResults.length > 0 && <span className="section-count">{rangeResults.length}</span>}
      </div>
      {isDimRange && <DimRangeHint tier={tier} />}
      {rangeResults.length === 0 ? (
        <div className="panel-message">
          <strong>No places found in this range.</strong>
          <p>Try a wider travel range - or a different starting point.</p>
        </div>
      ) : (
        <>
          <ol className="place-list">
            {visibleResults.map((scored, index) => (
              <PlaceCard key={scored.place.key} scored={scored} rank={index + 1} />
            ))}
          </ol>
          {hiddenCount > 0 && (
            <button type="button" className="show-more" onClick={() => setShowAll(true)}>
              Show {hiddenCount} more {hiddenCount === 1 ? 'place' : 'places'}
            </button>
          )}
          {showAll && rangeResults.length > SHORTLIST_LIMIT && (
            <button type="button" className="show-more show-more-collapse" onClick={() => setShowAll(false)}>
              Show fewer
            </button>
          )}
        </>
      )}
    </div>
  );
}
