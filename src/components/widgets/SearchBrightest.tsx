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


const TOP_COUNT = 3;


function rowMeta(scored: ScoredPlace, unit: TempUnit, system: UnitSystem): string {
  const { best, distanceKm } = scored;
  return `${formatSunHours(best.sunshineDuration)} sun · ${formatTemp(best.tempMax, unit)} · ${formatDistance(distanceKm, system)}`;
}


function scopeName(top: ScoredPlace[]): string {
  const first = codeOf(top[0].place);
  const shared = first !== '' && top.every((s) => codeOf(s.place) === first);
  
  
  return (shared ? countryDisplayName(top[0].place) : undefined) ?? 'range';
}


export function SearchBrightest() {
  const unit = useAppStore((s) => s.unit);
  const unitSystem = useAppStore((s) => s.unitSystem);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const closeSearch = useAppStore((s) => s.closeSearch);
  const { results, isLoading } = useSunnyPlaces();
  const { range } = useTravelDates(timeWindow);

  
  
  
  
  
  if (isLoading) return null;

  const top = results.slice(0, TOP_COUNT);
  if (top.length === 0) return <SuggestedDestinations />;

  return (
    <section className="search-section" aria-label="Brightest places in range">
      <SectionLabel
        text={`Brightest in ${scopeName(top)}`}
        
        
        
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
