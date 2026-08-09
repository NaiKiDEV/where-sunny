import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { codeOf } from '../../core/bannedCountries';
import { TRAVEL_TIERS } from '../../core/candidates/tiers';
import type { Origin, ScoredPlace, TierId } from '../../core/types';
import { forecastHorizon, HORIZON_DAYS, horizonStatus } from '../../core/dates/horizon';
import { daysUntilRangeStart, rangeLengthDays, type DateRange } from '../../core/dates/range';
import { useLocalDate } from '../../hooks/useLocalDate';
import { useTravelDates } from '../../hooks/useTravelDates';
import {
  countryDisplayName,
  dayLabel,
  formatDistance,
  formatSunHours,
  formatTemp,
  formatWeekendDate,
  type TempUnit,
  type UnitSystem,
} from '../../lib/format';
import { useAppStore } from '../../state/store';
import { HeroCard } from '../ui/HeroCard';
import { PlaceRow } from '../ui/PlaceRow';
import { ScreenHeader } from '../ui/ScreenHeader';
import { SectionLabel } from '../ui/SectionLabel';
import { HomeAnchor } from './HomeAnchor';
import { RankedWindowsEntry } from './RankedWindowsView';
import { WatchlistNote } from './WatchlistNote';

const DIM_RANGE_SCORE = 35;
const SHORTLIST_LIMIT = 20;
const MIN_RANKABLE_DAYS = 2;

interface ResultsListProps {
  results: ScoredPlace[];
  pinnedScored: ScoredPlace[];
  home: ScoredPlace | null;
  isLoading: boolean;
  error: Error | null;
  onOpenRanking: () => void;
  isExpanded: boolean;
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

function NextWeekAction({ label }: { label: string }) {
  const setTimeWindow = useAppStore((s) => s.setTimeWindow);
  return (
    <button type="button" className="dim-hint-action" onClick={() => setTimeWindow('week')}>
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

function OutOfHorizonMessage({ range, todayIso }: { range: DateRange; todayIso: string }) {
  const isPast = range.end < todayIso;
  const horizonEnd = formatWeekendDate(forecastHorizon(todayIso).end);
  const startsIn = daysUntilRangeStart(range, todayIso);
  return (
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

function heroSub(scored: ScoredPlace, unit: TempUnit): string {
  const { best } = scored;
  return `${dayLabel(best.date)} · ${formatSunHours(best.sunshineDuration)} sun · ${formatTemp(best.tempMax, unit)}`;
}

function rowMeta(scored: ScoredPlace, unit: TempUnit, system: UnitSystem): string {
  const { best, distanceKm } = scored;
  return `${dayLabel(best.date)} · ${formatSunHours(best.sunshineDuration)} sun · ${formatTemp(best.tempMax, unit)} · ${formatDistance(distanceKm, system)}`;
}

function exploreTitle(range: DateRange): string {
  if (range.start === range.end) return formatWeekendDate(range.start);
  return `${formatWeekendDate(range.start)} - ${formatWeekendDate(range.end)}`;
}

function exploreKicker(tier: TierId, origin: Origin, system: UnitSystem): string {
  return `Within ${formatDistance(TRAVEL_TIERS[tier].radiusKm, system)} of ${origin.label}`;
}

function placeCountMeta(count: number): string {
  return `${count} ${count === 1 ? 'place' : 'places'}`;
}

export function ResultsList({
  results,
  pinnedScored,
  home,
  isLoading,
  error,
  onOpenRanking,
  isExpanded,
}: ResultsListProps) {
  const tier = useAppStore((s) => s.tier);
  const origin = useAppStore((s) => s.origin);
  const openSearch = useAppStore((s) => s.openSearch);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const unit = useAppStore((s) => s.unit);
  const unitSystem = useAppStore((s) => s.unitSystem);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const { range, dates } = useTravelDates(timeWindow);
  const todayIso = useLocalDate();
  const status = horizonStatus(range, todayIso);
  const [showAll, setShowAll] = useState(false);

  const visibleResults = showAll ? results : results.slice(0, SHORTLIST_LIMIT);
  const hiddenCount = results.length - visibleResults.length;
  const [heroResult, ...restVisible] = visibleResults;

  const header = (
    <ScreenHeader
      title={exploreTitle(range)}
      kicker={isExpanded && origin ? exploreKicker(tier, origin, unitSystem) : undefined}
      meta={isExpanded ? undefined : placeCountMeta(results.length)}
      action={
        isExpanded
          ? {
              icon: MapPin,
              label: 'Change',
              ariaLabel: 'Change starting point',
              onClick: () => openSearch('origin'),
            }
          : undefined
      }
    />
  );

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

  if (status === 'past' || status === 'beyond') {
    return (
      <div className="results-list reveal-group">
        {header}
        {/* A followed span maturing is exactly the news a user with
            unforecastable dates picked wants, so it outlives the early return. */}
        <WatchlistNote />
        <OutOfHorizonMessage range={range} todayIso={todayIso} />
      </div>
    );
  }

  const isDimRange = results.length > 0 && results[0].score < DIM_RANGE_SCORE;
  const canRank =
    rangeLengthDays(range) >= MIN_RANKABLE_DAYS && pinnedScored.length + results.length >= 2;

  return (
    <div className="results-list reveal-group">
      {header}

      <WatchlistNote />

      {status === 'partial' && (
        <PartialHorizonHint range={range} todayIso={todayIso} coveredDays={dates.length} />
      )}

      {canRank && <RankedWindowsEntry range={range} onOpen={onOpenRanking} />}

      {isDimRange && <DimRangeHint tier={tier} />}

      {results.length === 0 ? (
        <div className="panel-message">
          <strong>No places found in this range.</strong>
          <p>Try a wider travel range - or a different starting point.</p>
        </div>
      ) : (
        <>
          {/* HeroCard has no onClick of its own, so this wraps it the way
              PlaceRow wraps its content internally - one composed control,
              one accessible name (mirrors RankedWindowsView's hero button). */}
          <button
            type="button"
            className="results-hero-button"
            aria-label={`Rank 1, ${heroResult.place.name}, sun score ${Math.round(heroResult.score)}`}
            onClick={() => selectPlace(heroResult.place.key)}
          >
            <HeroCard
              kickerLeft="Sunniest in range"
              kickerRight={formatDistance(heroResult.distanceKm, unitSystem)}
              score={heroResult.score}
              name={heroResult.place.name}
              sub={heroSub(heroResult, unit)}
              note={countryDisplayName(heroResult.place)}
            />
          </button>

          {restVisible.length > 0 && (
            <>
              <SectionLabel text="Then" meta={results.length - 1} />
              <ol className="place-list">
                {restVisible.map((scored, index) => (
                  <li key={scored.place.key}>
                    <PlaceRow
                      rank={index + 2}
                      name={scored.place.name}
                      flag={codeOf(scored.place)}
                      meta={rowMeta(scored, unit, unitSystem)}
                      score={scored.score}
                      onClick={() => selectPlace(scored.place.key)}
                    />
                  </li>
                ))}
              </ol>
            </>
          )}

          {hiddenCount > 0 && (
            <button type="button" className="show-more" onClick={() => setShowAll(true)}>
              Show {hiddenCount} more {hiddenCount === 1 ? 'place' : 'places'}
            </button>
          )}
          {showAll && results.length > SHORTLIST_LIMIT && (
            <button type="button" className="show-more show-more-collapse" onClick={() => setShowAll(false)}>
              Show fewer
            </button>
          )}
        </>
      )}

      {/* Design node LCFwk, "Home Verdict": last in the list, after every
          Place Row - it states where you are, it does not compete with the
          Hero Card above for the screen's headline result (see HomeAnchor.tsx
          and panel.css for the quieter treatment that goes with the move).
          gaFxs's own tree omits this node entirely on the "at rest" sheet
          height, but that is not a data-driven gate here: it is the same
          scrollable content, cropped to a shorter sheet (gaFxs's Sheet frame
          is 448px tall vs PdJsc's 726px - both bottom-anchored on the same
          844px canvas). Being last already reproduces that - it sits below
          the fold at rest and appears on scroll/expand - without an explicit
          isExpanded gate, which would hide it on desktop's panel (no sheet,
          no "at rest" state at all) and remove the compare bar's one home-vs-
          best comparison for most of the app's usage. */}
      {home && <HomeAnchor home={home} best={results[0] ?? null} />}
    </div>
  );
}
