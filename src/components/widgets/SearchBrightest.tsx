import { codeOf } from '../../core/bannedCountries';
import type { ScoredPlace } from '../../core/types';
import { useSunnyPlaces } from '../../hooks/useSunnyPlaces';
import { useTravelDates } from '../../hooks/useTravelDates';
import {
  countryDisplayName,
  formatDistance,
  formatSunHours,
  formatTemp,
  formatWeekendDate,
  type TempUnit,
  type UnitSystem,
} from '../../lib/format';
import { useAppStore } from '../../state/store';
import { PlaceRow } from '../ui/PlaceRow';
import { SectionLabel } from '../ui/SectionLabel';
import { SuggestedDestinations } from './SuggestedDestinations';

/** How many rows the design draws (nodes H1Fz1/K5tG9G/B3j4t). */
const TOP_COUNT = 3;

/** Sun, temp and distance - the same three facts ResultsList' rows carry. */
function rowMeta(scored: ScoredPlace, unit: TempUnit, system: UnitSystem): string {
  const { best, distanceKm } = scored;
  return `${formatSunHours(best.sunshineDuration)} sun · ${formatTemp(best.tempMax, unit)} · ${formatDistance(distanceKm, system)}`;
}

/**
 * "Brightest in <where>" - the section name the design writes as "BRIGHTEST IN
 * LITHUANIA". The country only gets named when every row actually shares one;
 * a range that straddles a border would otherwise be labelled with whichever
 * country happened to rank first.
 */
function scopeName(top: ScoredPlace[]): string {
  const first = codeOf(top[0].place);
  const shared = first !== '' && top.every((s) => codeOf(s.place) === first);
  // countryDisplayName gives up on an unmappable code rather than echoing it -
  // "range" is the same fallback a mixed-country range gets.
  return (shared ? countryDisplayName(top[0].place) : undefined) ?? 'range';
}

/**
 * The search screen's bottom block (design nodes F7Wi8 + Bright 1-3) - the
 * best-scoring places in the user's current travel range, ranked, so the screen
 * always answers "where should I go?" even before anything is typed.
 *
 * Reads the same `useSunnyPlaces` query the map and the results sheet already
 * ran, so opening search costs no extra request - React Query serves the cached
 * result for the identical key.
 *
 * With no origin there is nothing to rank yet, so the curated destinations take
 * over: that is the state SuggestedDestinations exists for, and an empty section
 * label would be worse than a different answer to the same question.
 */
export function SearchBrightest() {
  const unit = useAppStore((s) => s.unit);
  const unitSystem = useAppStore((s) => s.unitSystem);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const closeSearch = useAppStore((s) => s.closeSearch);
  const { results, isLoading } = useSunnyPlaces();
  const { range } = useTravelDates(timeWindow);

  // Nothing at all while the ranking is still in flight: the curated fallback is
  // a different answer to the same question, and showing it for a second only to
  // replace it with the real rows reads as the screen changing its mind. A
  // disabled query (no origin) reports isLoading false, so that case still gets
  // the fallback immediately.
  if (isLoading) return null;

  const top = results.slice(0, TOP_COUNT);
  if (top.length === 0) return <SuggestedDestinations />;

  return (
    <section className="search-section" aria-label="Brightest places in range">
      <SectionLabel
        text={`Brightest in ${scopeName(top)}`}
        // Upper-cased to match the design's own meta on this row ("SATURDAY"):
        // the search screen's metas are dates and verbs, not the mixed-case
        // phrases the rest of the app puts in this slot.
        meta={formatWeekendDate(range.start).toUpperCase()}
      />
      <ol className="place-list">
        {top.map((scored, index) => (
          <li key={scored.place.key}>
            <PlaceRow
              rank={index + 1}
              name={scored.place.name}
              flag={codeOf(scored.place)}
              meta={rowMeta(scored, unit, unitSystem)}
              score={scored.score}
              onClick={() => {
                selectPlace(scored.place.key);
                closeSearch();
              }}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
