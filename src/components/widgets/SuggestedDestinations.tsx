import { useMemo } from 'react';
import { Compass } from 'lucide-react';
import type { CuratedDestination } from '../../core/discovery/destinations';
import { visibleDestinations } from '../../core/discovery/destinations';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useAppStore } from '../../state/store';

function groupByRegion(items: CuratedDestination[]): [string, CuratedDestination[]][] {
  const groups = new Map<string, CuratedDestination[]>();
  for (const item of items) {
    const bucket = groups.get(item.region);
    if (bucket) bucket.push(item);
    else groups.set(item.region, [item]);
  }
  return [...groups.entries()];
}

export function SuggestedDestinations() {
  const setOrigin = useAppStore((s) => s.setOrigin);
  const { codes } = useBannedFilter();
  const groups = useMemo(() => groupByRegion(visibleDestinations(codes)), [codes]);

  if (groups.length === 0) return null;

  return (
    <section className="suggest" aria-label="Suggested sunny destinations">
      <p className="suggest-head">
        <Compass size={15} strokeWidth={2} aria-hidden />
        Or browse a destination
      </p>
      {groups.map(([region, items]) => (
        <div className="suggest-group" key={region}>
          <p className="suggest-region">{region}</p>
          <div className="suggest-chips">
            {items.map((d) => (
              <button
                key={`${d.countryCode}-${d.name}`}
                type="button"
                className="pill suggest-chip touch-target"
                onClick={() => setOrigin({ lat: d.lat, lon: d.lon, label: d.name })}
              >
                <span>{d.name}</span>
                <span className="suggest-chip-country">{d.country}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
