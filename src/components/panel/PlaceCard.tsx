import { memo } from 'react';
import { Star } from 'lucide-react';
import type { ScoredPlace } from '../../core/types';
import { countryFlag, dayLabel, formatDistance, formatSunHours, formatTemp } from '../../lib/format';
import { scoreColor, scoreTextColor } from '../../lib/scoreColor';
import { scoreWord } from '../../lib/scoreLabel';
import { useAppStore } from '../../state/store';
import { TerrainTag } from './TerrainTag';

interface PlaceCardProps {
  scored: ScoredPlace;
  /** Position in the ranked list; omitted for pinned places (shown with a star). */
  rank?: number;
  /**
   * Drop the `<li>` wrapper because the caller is already the list item. The
   * cross-place ranking groups a card with its window line inside one entry, so
   * a card bringing its own list item would announce twenty one-item lists.
   */
  bare?: boolean;
}

function PlaceCardRow({ scored, rank, bare = false }: PlaceCardProps) {
  const selectPlace = useAppStore((s) => s.selectPlace);
  const unit = useAppStore((s) => s.unit);
  const system = useAppStore((s) => s.unitSystem);
  const { place, best, distanceKm, score } = scored;

  const card = (
    <button type="button" className="place-card" onClick={() => selectPlace(place.key)}>
      <span className={`place-rank${rank === undefined ? ' place-rank-pin' : ''}`}>
        {rank === undefined ? <Star size={14} strokeWidth={0} fill="currentColor" aria-hidden /> : rank}
      </span>
      <span className="place-card-body">
        <span className="place-name">
          {place.name} <span className="place-flag">{countryFlag(place.country)}</span>
          <TerrainTag elevation={place.elevation} />
        </span>
        <span className="place-meta">
          {dayLabel(best.date)} · {formatSunHours(best.sunshineDuration)} sun ·{' '}
          {formatTemp(best.tempMax, unit)} · {formatDistance(distanceKm, system)}
        </span>
      </span>
      <span
        className="score-badge"
        style={{ background: scoreColor(score), color: scoreTextColor(score) }}
        title={`${score} - ${scoreWord(score)}`}
        aria-label={`Sun score ${score}, ${scoreWord(score)}`}
      >
        {score}
      </span>
    </button>
  );

  return bare ? card : <li className="place-card-item">{card}</li>;
}

// "Show all" renders up to 300 of these; `scored` comes from a stable useMemo
// and the store selectors are atomic, so memo keeps unrelated panel re-renders
// off the whole list.
export const PlaceCard = memo(PlaceCardRow);
