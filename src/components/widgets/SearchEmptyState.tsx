import { useMemo } from 'react';
import { codeOf } from '../../core/bannedCountries';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { countryFlag } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { RecentPlaceChip } from '../ui/RecentPlaceChip';
import { SectionLabel } from '../ui/SectionLabel';
import { SuggestedDestinations } from './SuggestedDestinations';

/**
 * The explore empty state: one coherent surface that shows recently
 * searched/previewed places first (when there are any), then the curated
 * "start somewhere sunny" suggestions - never two competing blocks. Recents
 * re-open as a preview; suggestions set the origin (see SuggestedDestinations).
 */
export function SearchEmptyState() {
  const recentPlaces = useAppStore((s) => s.recentPlaces);
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);
  const { isBanned } = useBannedFilter();

  // Persisted recents are purged on rehydrate, but a same-session ban could
  // still leave a stale entry - filter defensively so nothing banned surfaces.
  const recents = useMemo(
    () => recentPlaces.filter((p) => !isBanned(p)),
    [recentPlaces, isBanned],
  );

  return (
    <div className="empty-state">
      {recents.length > 0 && (
        <section className="recent" aria-label="Recent places">
          <SectionLabel text="Recent" meta={recents.length} />
          <div className="recent-place-chip-list">
            {recents.map((place) => (
              <RecentPlaceChip
                key={place.key}
                label={`${countryFlag(codeOf(place))} ${place.name}`}
                onClick={() => setPreviewPlace(place)}
              />
            ))}
          </div>
        </section>
      )}
      <SuggestedDestinations />
    </div>
  );
}
