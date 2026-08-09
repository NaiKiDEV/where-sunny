import { useMemo } from 'react';
import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import { codeOf } from '../../core/bannedCountries';
import { type DateRange, rangeLengthDays } from '../../core/dates/range';
import {
  rankWindows,
  type RankedWindow,
  type UnrankedReason,
  type WindowRanking,
} from '../../core/outlook/rankWindows';
import { toDayNumber, type BestWindowResult } from '../../core/outlook/windowSearch';
import type { Place, ScoredDay, ScoredPlace } from '../../core/types';
import { useLocalDate } from '../../hooks/useLocalDate';
import { useTravelDates } from '../../hooks/useTravelDates';
import {
  dayOfMonth,
  formatSunHours,
  formatTemp,
  formatWeekendDate,
  shortDayLabel,
  type TempUnit,
} from '../../lib/format';
import { scoreBand } from '../../lib/scoreColor';
import { useAppStore } from '../../state/store';
import { HeroCard } from '../ui/HeroCard';
import { InsetNote } from '../ui/InsetNote';
import { PlaceRow } from '../ui/PlaceRow';
import { ScreenHeader } from '../ui/ScreenHeader';
import { SectionLabel } from '../ui/SectionLabel';
import { WeekDayColumn } from '../ui/WeekDayColumn';

/**
 * "I have leave booked 10-24 August - where do I go, and which days?"
 *
 * The single-place best-window chip answers that one place at a time, so
 * comparing six candidates means opening six panels and remembering six chips.
 * This runs the same window search across the whole shortlist at once and
 * orders the answers. It is deliberately a ranked list, not a comparison grid:
 * the ranking IS the comparison, scored by the one model the rest of the app
 * already agrees with. (v2 design node k93KT, "04 Best days".)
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

/**
 * The ranking key is a mean, so a window built from fewer days than the
 * shortlist's own union coverage clears a high bar more easily - the module
 * reports coverage rather than secretly discounting it, and this is the line
 * that gets it on screen.
 */
function thinCaveat(entry: RankedWindow<ScoredPlace>, shortlistCoveredDays: number): string | null {
  const { coveredDays, requestedDays } = entry.coverage;
  if (coveredDays >= shortlistCoveredDays) return null;
  return `Only ${coveredDays} of your ${requestedDays} days are forecast here - a short stretch scores high more easily.`;
}

function windowMeta(window: BestWindowResult): string {
  const { length } = window;
  return `${length} ${length === 1 ? 'day' : 'days'} · ${formatWeekendDate(window.startDate)} - ${formatWeekendDate(window.endDate)}`;
}

interface DayPeak {
  date: string;
  bestScore: number;
  bestPlaceName: string;
}

/**
 * Best score any shortlisted place reaches on each in-range day - the data
 * behind the week rail and the softest-day callout. A day nobody covers is
 * left out rather than drawn as a fabricated zero.
 */
function peaksByDay(shortlist: ScoredPlace[], range: DateRange): DayPeak[] {
  const byDate = new Map<string, DayPeak>();
  for (const scored of shortlist) {
    for (const day of scored.days) {
      if (day.date < range.start || day.date > range.end) continue;
      if (!Number.isFinite(day.score)) continue;
      const current = byDate.get(day.date);
      if (!current || day.score > current.bestScore) {
        byDate.set(day.date, { date: day.date, bestScore: day.score, bestPlaceName: scored.place.name });
      }
    }
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Total (day, place) pairs with a real score inside the range - the count
 *  behind "N pairs", now that the screen ranks pairs rather than places alone. */
function countScoredPairs(shortlist: ScoredPlace[], range: DateRange): number {
  let count = 0;
  for (const scored of shortlist) {
    for (const day of scored.days) {
      if (day.date >= range.start && day.date <= range.end && Number.isFinite(day.score)) count += 1;
    }
  }
  return count;
}

/** The single sunniest day inside a place's own recommended window - the
 *  specific (day, place) pair the hero card spotlights, rather than the
 *  window's average. */
function peakDayInWindow(scored: ScoredPlace, startDate: string, endDate: string): ScoredDay | null {
  let best: ScoredDay | null = null;
  for (const day of scored.days) {
    if (day.date < startDate || day.date > endDate) continue;
    if (!Number.isFinite(day.score)) continue;
    if (!best || day.score > best.score) best = day;
  }
  return best;
}

function daysOutLabel(dateIso: string, todayIso: string): string {
  const diff = toDayNumber(dateIso) - toDayNumber(todayIso);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `${diff} days out`;
}

function heroSub(placeName: string, day: ScoredDay, unit: TempUnit): string {
  return `${placeName} · ${formatSunHours(day.sunshineDuration)} sun · ${formatTemp(day.tempMax, unit)}`;
}

interface RankedWindowsViewProps {
  results: ScoredPlace[];
  pinnedScored: ScoredPlace[];
  onBack: () => void;
}

export function RankedWindowsView({ results, pinnedScored, onBack }: RankedWindowsViewProps) {
  const timeWindow = useAppStore((s) => s.timeWindow);
  const { range } = useTravelDates(timeWindow);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const unit = useAppStore((s) => s.unit);
  const todayIso = useLocalDate();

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

  const dayPeaks = useMemo(() => peaksByDay(shortlist, range), [shortlist, range]);
  const pairCount = useMemo(() => countScoredPairs(shortlist, range), [shortlist, range]);

  const coverage = coverageLine(ranking);
  const empty = emptyMessage(ranking.status, shortlist.length > 0);

  // Design node k93KT stands the rank-1 pair up as the Hero Card and resumes
  // the Place Row list at rank 2 - the hero is not a duplicate of the list's
  // own top entry, it IS that entry, shown by its single sunniest day rather
  // than its window average.
  const [heroEntry, ...restEntries] = ranking.entries;
  const heroPeakDay = heroEntry
    ? peakDayInWindow(heroEntry.place, heroEntry.window.startDate, heroEntry.window.endDate)
    : null;
  const heroThinNote = heroEntry ? thinCaveat(heroEntry, ranking.coverage.coveredDays) : null;

  // A real, derivable echo of the design's "Wednesday is the week's write-off"
  // line: the day where even the best available place-day pair still trails
  // every other day, named alongside whichever place gets closest to saving it.
  const softestDay = useMemo(() => {
    if (dayPeaks.length < 2) return null;
    const worst = dayPeaks.reduce((min, day) => (day.bestScore < min.bestScore ? day : min));
    if (scoreBand(worst.bestScore).index > 2) return null;
    return (
      `${shortDayLabel(worst.date)} is the softest day in range · ${Math.round(worst.bestScore)} ` +
      `at its very best, and only in ${worst.bestPlaceName}.`
    );
  }, [dayPeaks]);

  return (
    <div className="ranked-windows reveal-group">
      <div className="ranked-header-row">
        {/* Design node k93KT disables both the grabber and the trailing slot on
            its Screen Header and shows no back control at all - but the screen
            still needs one to return to the results list, so this borrows the
            back-button shape used elsewhere in the v2 design (Sug Back / Itin
            Back / CH Back) rather than inventing a new one. */}
        <button type="button" className="ranked-back touch-target" onClick={onBack} aria-label="Back">
          <ChevronLeft size={22} strokeWidth={2} aria-hidden />
        </button>
        <ScreenHeader
          className="ranked-header"
          size="large"
          kicker={`${formatWeekendDate(range.start)} - ${formatWeekendDate(range.end)} · ${rangeLengthDays(range)} ${rangeLengthDays(range) === 1 ? 'day' : 'days'}`}
          title="Best days"
          sub="One question, not two - which day and which place, ranked together."
        />
      </div>

      {coverage && <InsetNote icon={CalendarRange}>{coverage}</InsetNote>}

      {shortlist.length > 0 && (
        <>
          <div className="ranked-week-rail" role="group" aria-label="Sun score by day">
            {dayPeaks.map((day) => (
              <WeekDayColumn
                key={day.date}
                day={shortDayLabel(day.date)}
                date={String(dayOfMonth(day.date))}
                score={Math.round(day.bestScore)}
                selected={heroPeakDay?.date === day.date}
              />
            ))}
          </div>

          <SectionLabel
            text="Day and place, ranked together"
            meta={`${pairCount} ${pairCount === 1 ? 'pair' : 'pairs'}`}
          />
        </>
      )}

      {ranking.entries.length > 0 ? (
        <>
          {heroEntry && heroPeakDay && (
            <button
              type="button"
              className="ranked-hero-button"
              onClick={() => selectPlace(heroEntry.place.place.key)}
              aria-label={`Rank 1, ${heroEntry.place.place.name}, ${formatWeekendDate(heroPeakDay.date)}, sun score ${Math.round(heroPeakDay.score)}`}
            >
              <HeroCard
                kickerLeft="Best of the range"
                kickerRight={daysOutLabel(heroPeakDay.date, todayIso)}
                score={heroPeakDay.score}
                name={formatWeekendDate(heroPeakDay.date)}
                sub={heroSub(heroEntry.place.place.name, heroPeakDay, unit)}
                note={heroThinNote ?? undefined}
              />
            </button>
          )}

          {restEntries.length > 0 && (
            <ol className="ranked-list">
              {restEntries.map((entry, index) => {
                const note = thinCaveat(entry, ranking.coverage.coveredDays);
                return (
                  <li key={entry.key} className="ranked-row">
                    <PlaceRow
                      rank={index + 2}
                      name={entry.place.place.name}
                      flag={codeOf(entry.place.place)}
                      meta={windowMeta(entry.window)}
                      score={entry.window.avgScore}
                      onClick={() => selectPlace(entry.place.place.key)}
                    />
                    {note && <p className="ranked-row-note">{note}</p>}
                  </li>
                );
              })}
            </ol>
          )}
        </>
      ) : (
        <div className="ranked-empty">
          <p className="ranked-empty-title">{empty.title}</p>
          <p className="ranked-empty-body">{empty.body}</p>
        </div>
      )}

      {softestDay && <p className="ranked-write-off">{softestDay}</p>}

      {/* A place the user shortlisted that did not rank says why rather than
          silently vanishing (DESIGN-LANGUAGE §8). */}
      {ranking.unranked.length > 0 && (
        <section aria-label="Places that did not rank">
          <SectionLabel text="Not ranked" meta={ranking.unranked.length} />
          <ul className="ranked-unranked-list">
            {ranking.unranked.map((item) => (
              <li key={item.key}>
                <PlaceRow
                  name={item.place.place.name}
                  flag={codeOf(item.place.place)}
                  meta={UNRANKED_REASON[item.reason]}
                  score={item.place.score}
                />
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
