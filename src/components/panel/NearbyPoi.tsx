import type { LatLon } from '../../core/types';
import { useNearbyPoi } from '../../hooks/useNearbyPoi';
import { SectionLabel } from '../ui/SectionLabel';

export function NearbyPoi({ coords }: { coords: LatLon }) {
  const { poi, isLoading, isError } = useNearbyPoi(coords);

  if (isLoading) {
    return (
      <section className="poi" aria-label="Nearby attractions">
        <SectionLabel text="Within a short walk" />
        <p className="poi-note">Finding nearby places...</p>
      </section>
    );
  }

  if (isError || poi.length === 0) return null;

  return (
    <section className="poi" aria-label="Nearby attractions">
      <SectionLabel text="Within a short walk" />
      <div className="poi-row">
        {poi.map((p) => (
          <a
            key={p.pageId}
            className="chip touch-target"
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="chip-label">{p.title}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
