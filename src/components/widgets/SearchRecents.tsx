import { useMemo } from 'react';
import { codeOf } from '../../core/bannedCountries';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { countryFlag } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { RecentPlaceChip } from '../ui/RecentPlaceChip';
import { SectionLabel } from '../ui/SectionLabel';

/**
 * The search screen's RECENT block (design nodes wWVK5 + wcq8r) - places the
 * user recently searched or previewed, re-openable in one tap, with the label's
 * own Clear action.
 *
 * It sits below the matches rather than replacing them: the design shows a live
 * query, its matches, and recents all at once, because a recent is a shortcut
 * back to somewhere you already looked at, not a placeholder for a search you
 * have not run yet. Renders nothing when there is nothing to recall.
 *
 * The chips carry no score dot: the store holds recents as plain places with no
 * forecast, and RecentPlaceChip's dot is a miniature sun score, not a bullet -
 * so there is nothing honest to colour it with. The flag prefix carries the
 * country the design's dot never did.
 */
export function SearchRecents() {
  const recentPlaces = useAppStore((s) => s.recentPlaces);
  const clearRecentPlaces = useAppStore((s) => s.clearRecentPlaces);
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);
  const closeSearch = useAppStore((s) => s.closeSearch);
  const { isBanned } = useBannedFilter();

  // Persisted recents are purged on rehydrate, but a same-session ban could
  // still leave a stale entry - filter defensively so nothing banned surfaces.
  const recents = useMemo(() => recentPlaces.filter((p) => !isBanned(p)), [recentPlaces, isBanned]);

  if (recents.length === 0) return null;

  return (
    <section className="search-section" aria-label="Recent places">
      <SectionLabel text="Recent" action={{ label: 'Clear', onClick: clearRecentPlaces }} />
      <div className="recent-place-chip-list">
        {recents.map((place) => (
          <RecentPlaceChip
            key={place.key}
            label={`${countryFlag(codeOf(place))} ${place.name}`}
            onClick={() => {
              setPreviewPlace(place);
              closeSearch();
            }}
          />
        ))}
      </div>
    </section>
  );
}
