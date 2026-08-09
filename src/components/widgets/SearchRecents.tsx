import { useMemo } from 'react';
import { codeOf } from '../../core/bannedCountries';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { countryFlag } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { RecentPlaceChip } from '../ui/RecentPlaceChip';
import { SectionLabel } from '../ui/SectionLabel';


export function SearchRecents() {
  const recentPlaces = useAppStore((s) => s.recentPlaces);
  const clearRecentPlaces = useAppStore((s) => s.clearRecentPlaces);
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);
  const closeSearch = useAppStore((s) => s.closeSearch);
  const { isBanned } = useBannedFilter();

  
  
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
