import { useMemo } from 'react';
import { CalendarCheck, CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import { type DateRange, rangeLengthDays } from '../../core/dates/range';
import {
  rankWindows,
  type RankedWindow,
  type UnrankedReason,
  type WindowRanking,
} from '../../core/outlook/rankWindows';
import type { Place, ScoredPlace } from '../../core/types';
import { useTravelDates } from '../../hooks/useTravelDates';
import { countryFlag, formatWeekendDate } from '../../lib/format';
import { scoreColor, scoreTextColor } from '../../lib/scoreColor';
import { useAppStore } from '../../state/store';
import { PlaceCard } from './PlaceCard';

/**
 * "I have leave booked 10-24 August - where do I go, and which days?"
 *
 * The single-place best-window chip answers that one place at a time, so
 * comparing six candidates means opening six panels and remembering six chips.
 * This runs the same window search across the whole shortlist at once and
 * orders the answers. It is deliberately a ranked list, not a comparison grid:
 * the ranking IS the comparison, scored by the one model the rest of the app
 * already agrees with.
 */

/** The candidate grid runs to hundreds of places; only the visible shortlist is ranked. */
const RANKED_RESULT_LIMIT = 20;

/**
 * A pin is a clone of its city carrying a `p:` prefix (see PlaceDetail's
 * pinKey), so the two must collapse to one entry rather than rank twice.
 */
function baseKey(place: Place): string {
  return place.key.startsWith('p:') ? place.key.slice(2) : place.key;
}

const UNRANKED_REASON: Record<UnrankedReason, string> = {
  'no-data': 'no forecast for these dates yet',
  'no-window': 'not enough days in a row to make a window',
  'below-floor': 'no stretch here worth recommending',
};

interface EmptyMessage {
  title: string;
  body: string;
}

/**
 * An empty ranking is a legitimate answer, not a failure - but which answer
 * depends on why, and the module already distinguishes the cases.
 */
function emptyMessage(
  status: WindowRanking<ScoredPlace>['status'],
  hasShortlist: boolean,
): EmptyMessage {
  if (!hasShortlist) {
    return {
      title: 'Nothing to rank yet.',
      body: 'Watch a place, or wait for results in this range, and the ranking fills in.',
    };
  }
  if (status === 'beyond-forecast') {
    return {
      title: 'Too far out to rank.',
      body: 'No forecast reaches these dates yet - check back nearer the time.',
    };
  }
  if (status === 'before-forecast') {
    return {
      title: 'Those dates have passed.',
      body: 'Pick new travel dates and the ranking comes back.',
    };
  }
  if (status === 'uncovered') {
    return {
      title: 'No forecast covers these dates.',
      body: 'Nothing on your shortlist has forecast days inside this span yet.',
    };
  }
  return {
    title: 'Nothing clears the bar for these dates.',
    body:
      'No place on your shortlist has a stretch worth recommending - each one is listed below ' +
      'with why.',
  };
}

/** Union coverage across the shortlist; only worth a line when it falls short. */
function coverageLine(ranking: WindowRanking<ScoredPlace>): string | null {
  if (ranking.status !== 'partial') return null;
  const { coverage } = ranking;
  const reach = coverage.lastCoveredDate ? formatWeekendDate(coverage.lastCoveredDate) : null;
  if (!reach) return null;
  const { coveredDays, requestedDays } = coverage;
  return `Forecasts reach ${reach} - ranked on ${coveredDays} of your ${requestedDays} days.`;
}

interface RankedEntryRowProps {
  entry: RankedWindow<ScoredPlace>;
  rank: number;
  /** Union coverage across the shortlist - the yardstick this entry is thin against. */
  shortlistCoveredDays: number;
}

function RankedEntryRow({ entry, rank, shortlistCoveredDays }: RankedEntryRowProps) {
  const avg = Math.round(entry.window.avgScore);
  const { coveredDays, requestedDays } = entry.coverage;
  // Measured against the shortlist, not against the request: when the horizon
  // cuts every place off at the same day, the one line above the list already
  // said so and repeating it on all twenty entries is noise. This fires for the
  // place that is thinner than its neighbours, which is the comparison the
  // ranked average can otherwise flatter.
  const isThin = coveredDays < shortlistCoveredDays;
  return (
    <div className="ranked-entry">
      <ol className="place-list">
        <PlaceCard scored={entry.place} rank={rank} />
      </ol>
      <p className="best-window ranked-window">
        <CalendarCheck size={16} strokeWidth={2} aria-hidden />
        <span className="best-window-text">
          {entry.window.length} days · {formatWeekendDate(entry.window.startDate)} -{' '}
          {formatWeekendDate(entry.window.endDate)} · avg{' '}
          <span
            className="best-window-avg"
            style={{ background: scoreColor(avg), color: scoreTextColor(avg) }}
          >
            {avg}
          </span>
        </span>
      </p>
      {/* The ranking key is a mean, so it is length-neutral - but a mean over two
          days clears a high bar far more easily than one over fifteen. The
          module reports coverage rather than secretly discounting it, which
          only helps if the number reaches the screen. */}
      {isThin && (
        <p className="ranked-thin">
          Only {coveredDays} of your {requestedDays} days are forecast here - a short stretch scores
          high more easily.
        </p>
      )}
    </div>
  );
}

interface RankedWindowsViewProps {
  results: ScoredPlace[];
  pinnedScored: ScoredPlace[];
  onBack: () => void;
}

export function RankedWindowsView({ results, pinnedScored, onBack }: RankedWindowsViewProps) {
  const timeWindow = useAppStore((s) => s.timeWindow);
  const { range } = useTravelDates(timeWindow);

  /*
   * Pins and the visible results are already scored over the whole fetched
   * horizon by the two grid requests the list makes, so the entire ranking
   * costs zero extra requests - well inside the "one batched call, never one
   * per place" budget.
   *
   * That also fixes the shortlist at places the app can open: tapping a ranked
   * card calls selectPlace, which ResultsPanel resolves against exactly these
   * arrays. A place fetched only for this view would rank fine and then swallow
   * the tap, so trip stops enter here through their pin or their results row,
   * not through a fetch of their own.
   */
  const shortlist = useMemo(() => {
    const seen = new Set<string>();
    const list: ScoredPlace[] = [];
    for (const scored of [...pinnedScored, ...results.slice(0, RANKED_RESULT_LIMIT)]) {
      const key = baseKey(scored.place);
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(scored);
    }
    return list;
  }, [pinnedScored, results]);

  const ranking = useMemo(
    () =>
      rankWindows(
        shortlist.map((scored) => ({
          key: scored.place.key,
          place: scored,
          days: scored.days.map((day) => ({ date: day.date, score: day.score })),
        })),
        { startDate: range.start, endDate: range.end },
      ),
    [shortlist, range.start, range.end],
  );

  const coverage = coverageLine(ranking);
  const empty = emptyMessage(ranking.status, shortlist.length > 0);

  return (
    <div className="ranked-windows">
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <div className="place-detail-title-text">
            <h2 className="ranked-title">
              <CalendarRange size={20} strokeWidth={2.2} aria-hidden /> Which place, which days
            </h2>
            <p className="place-detail-sub">
              {formatWeekendDate(range.start)} - {formatWeekendDate(range.end)} ·{' '}
              {rangeLengthDays(range)} days · {shortlist.length}{' '}
              {shortlist.length === 1 ? 'place' : 'places'}
            </p>
          </div>
        </div>
      </header>

      {coverage && <p className="dim-hint">{coverage}</p>}

      {ranking.entries.length > 0 ? (
        <div className="ranked-list">
          {ranking.entries.map((entry, index) => (
            <RankedEntryRow
              key={entry.key}
              entry={entry}
              rank={index + 1}
              shortlistCoveredDays={ranking.coverage.coveredDays}
            />
          ))}
        </div>
      ) : (
        <div className="panel-message">
          <strong>{empty.title}</strong>
          <p>{empty.body}</p>
        </div>
      )}

      {/* A place the user shortlisted that did not rank says why rather than
          silently vanishing (DESIGN-LANGUAGE §8). The section carries no block
          class because it needs no rules of its own - the surrounding flex gap
          already separates it from the ranked list. */}
      {ranking.unranked.length > 0 && (
        <section aria-label="Places that did not rank">
          <div className="section-header">
            <span className="section-title">Not ranked</span>
            <span className="section-count">{ranking.unranked.length}</span>
          </div>
          <ul className="ranked-unranked-list">
            {ranking.unranked.map((item) => (
              <li key={item.key} className="ranked-unranked-row">
                <span className="ranked-unranked-name">
                  {item.place.place.name}{' '}
                  <span className="place-flag">{countryFlag(item.place.place.country)}</span>
                </span>
                <span className="ranked-unranked-reason">{UNRANKED_REASON[item.reason]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** The way in, from the results list. Shows the span it will answer for. */
export function RankedWindowsEntry({ range, onOpen }: { range: DateRange; onOpen: () => void }) {
  const days = rangeLengthDays(range);
  return (
    <button type="button" className="ranked-open touch-target" onClick={onOpen}>
      <CalendarRange size={18} strokeWidth={2} aria-hidden className="ranked-open-icon" />
      <span className="ranked-open-text">
        <span className="ranked-open-title">Which place, which days</span>
        <span className="ranked-open-sub">
          {formatWeekendDate(range.start)} - {formatWeekendDate(range.end)} · {days} days
        </span>
      </span>
      <ChevronRight size={16} strokeWidth={2} aria-hidden className="ranked-open-caret" />
    </button>
  );
}
