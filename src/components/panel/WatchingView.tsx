import { useEffect, useMemo } from 'react';
import { CalendarClock, Plus, Star } from 'lucide-react';
import { codeOf } from '../../core/bannedCountries';
import { prunePastWatches, sortWatchlist, type WatchEntry } from '../../core/watchlist/watchlist';
import { useLocalDate } from '../../hooks/useLocalDate';
import { usePinnedPlaces } from '../../hooks/usePinnedPlaces';
import {
  countryDisplayName,
  dayLabel,
  formatDateRangeCompact,
  formatDistance,
  formatSunHours,
  formatTemp,
  type TempUnit,
  type UnitSystem,
} from '../../lib/format';
import { formatRelativeTime } from '../../lib/pwa';
import type { ScoredPlace } from '../../core/types';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { HeroCard } from '../ui/HeroCard';
import { InsetNote } from '../ui/InsetNote';
import { PlaceRow } from '../ui/PlaceRow';
import { ScreenHeader } from '../ui/ScreenHeader';
import { SectionLabel } from '../ui/SectionLabel';

/** Matches PlaceCard's day+sun+temp triple, minus distance - the hero already
 *  carries distance in its kicker row, so repeating it here would be the same
 *  fact twice in one card. */
function heroSub(scored: ScoredPlace, unit: TempUnit): string {
  const { best } = scored;
  return `${dayLabel(best.date)} · ${formatSunHours(best.sunshineDuration)} sun · ${formatTemp(best.tempMax, unit)}`;
}

/** Shorter than PlaceCard's meta - day is dropped since a watched place's "day"
 *  is always "the best one coming up", which the row doesn't rank by. */
function rowMeta(scored: ScoredPlace, unit: TempUnit, system: UnitSystem): string {
  const { best, distanceKm } = scored;
  return `${formatSunHours(best.sunshineDuration)} sun · ${formatTemp(best.tempMax, unit)} · ${formatDistance(distanceKm, system)}`;
}

/** One honest line about the followed date spans - no forecast verdict, since
 *  that needs its own fetch (WatchlistNote's job) and this screen only states
 *  what is already known: which place, which dates, how many more. */
function watchlistFootnote(entries: WatchEntry[]): string | null {
  if (entries.length === 0) return null;
  const [next] = entries;
  const span = formatDateRangeCompact(next.range);
  if (entries.length === 1) return `Also following ${next.place.name} for ${span}`;
  return `Also following ${entries.length} date spans - next is ${next.place.name}, ${span}`;
}

/** Design node M5vGsZ folds the saved-place count and "last opened" into one
 *  kicker line ("5 saved places · Last opened Tuesday"), not the separate sub
 *  paragraph the code used to render this in. The relative-time half is
 *  honest about what `watchOpenedAt` actually knows (see `formatRelativeTime`)
 *  rather than the design's day-name phrasing - a place watched but never
 *  opened has no entry there, so `openedLabel` is null and that half is
 *  dropped rather than fabricated. */
export function watchingKicker(pinnedCount: number, openedLabel: string | null): string | undefined {
  if (pinnedCount === 0) return undefined;
  const count = `${pinnedCount} saved place${pinnedCount === 1 ? '' : 's'}`;
  return openedLabel ? `${count} · Last opened ${openedLabel}` : count;
}

export function WatchingView() {
  const pinned = useAppStore((s) => s.pinned);
  const watchlist = useAppStore((s) => s.watchlist);
  const watchOpenedAt = useAppStore((s) => s.watchOpenedAt);
  const pruneWatchlist = useAppStore((s) => s.pruneWatchlist);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const openSearch = useAppStore((s) => s.openSearch);
  const unit = useAppStore((s) => s.unit);
  const unitSystem = useAppStore((s) => s.unitSystem);
  const todayIso = useLocalDate();
  const { pinnedScored, isLoading } = usePinnedPlaces();

  // Mirrors WatchlistNote's own effect - this screen can be the only one
  // mounted in a session, so it cannot rely on that component's mount to keep
  // finished spans from piling up against MAX_WATCHLIST.
  useEffect(() => {
    pruneWatchlist();
  }, [pruneWatchlist, todayIso]);

  const activeWatches = useMemo(
    () => sortWatchlist(prunePastWatches(watchlist, todayIso)),
    [watchlist, todayIso],
  );

  const ranked = useMemo(
    () => [...pinnedScored].sort((a, b) => b.score - a.score),
    [pinnedScored],
  );
  const hero = ranked[0] ?? null;
  const rest = ranked.slice(1);
  const hasPins = pinnedScored.length > 0;
  const footnote = watchlistFootnote(activeWatches);

  // "Last opened" for the place this screen leads with. Selecting a place's
  // detail (from anywhere in the app, not just this screen) is what records
  // it - a place watched but never opened simply has no entry, and stays
  // silent here rather than falling back to when it was pinned.
  const heroOpenedIso = hero ? watchOpenedAt[hero.place.key] : undefined;
  const heroOpenedLabel = heroOpenedIso ? formatRelativeTime(heroOpenedIso) : null;

  return (
    <div className="watching-view reveal-group">
      <ScreenHeader
        title="Watching"
        size="large"
        kicker={watchingKicker(pinned.length, heroOpenedLabel)}
        action={{
          icon: Plus,
          label: 'Add',
          ariaLabel: 'Watch a place',
          onClick: () => openSearch('explore'),
        }}
      />

      {isLoading && <p className="watching-loading">Loading watched places…</p>}

      {!isLoading && !hasPins && (
        <div className="watching-empty">
          <p className="watching-empty-text">
            Nothing watched yet - watch a place to keep its forecast at the top.
          </p>
          <ButtonGhost
            label="Watch a place"
            icon={Star}
            variant="raised"
            fullWidth
            onClick={() => openSearch('explore')}
          />
        </div>
      )}

      {!isLoading && hero && (
        // HeroCard has no onClick of its own, so this wraps it the way
        // PlaceRow wraps its content internally - one composed control, one
        // accessible name (mirrors ResultsList/RankedWindowsView's hero button).
        <button
          type="button"
          className="watching-hero-button"
          aria-label={`Best of what you watch, ${hero.place.name}, sun score ${Math.round(hero.score)}`}
          onClick={() => selectPlace(hero.place.key)}
        >
          <HeroCard
            kickerLeft="Best of what you watch"
            kickerRight={formatDistance(hero.distanceKm, unitSystem)}
            score={hero.score}
            name={hero.place.name}
            sub={heroSub(hero, unit)}
            note={countryDisplayName(hero.place)}
          />
        </button>
      )}

      {!isLoading && rest.length > 0 && (
        <>
          <SectionLabel text="Also watching" meta={rest.length} />
          <ol className="watching-list">
            {rest.map((scored) => (
              <li key={scored.place.key} className="watching-row">
                <PlaceRow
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

      {footnote && (
        <InsetNote icon={CalendarClock} className="watching-footnote">
          {footnote}
        </InsetNote>
      )}
    </div>
  );
}
