import { MapPinned, type LucideIcon } from 'lucide-react';
import { CompareBarRow } from './CompareBarRow';
import { SunBar } from './SunBar';

export interface SuggestionCardProps {
  kindIcon: LucideIcon;
  kindLabel: string;
  name: string;
  stops: string;
  days: number[];
  score: number;
  homeScore?: number;
  stats: string;
  highlighted?: boolean;
  selected?: boolean;
  mapLabel?: string;
  onShowOnMap?: () => void;
  className?: string;
}

export function SuggestionCard({
  kindIcon: KindIcon,
  kindLabel,
  name,
  stops,
  days,
  score,
  homeScore,
  stats,
  highlighted = false,
  selected = false,
  mapLabel = 'Show on map',
  onShowOnMap,
  className,
}: SuggestionCardProps) {
  const classes = [
    'suggestion-offer-card',
    highlighted && 'is-highlighted',
    selected && 'is-selected',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      <div className="suggestion-offer-kind">
        <KindIcon size={14} strokeWidth={2} aria-hidden className="suggestion-offer-kind-icon" />
        <span className="suggestion-offer-kind-label">{kindLabel}</span>
        {onShowOnMap && (
          <button
            type="button"
            className="suggestion-offer-map"
            aria-pressed={selected}
            aria-label={`Show ${name} on the map`}
            onClick={onShowOnMap}
          >
            <MapPinned size={14} strokeWidth={2} aria-hidden />
            {mapLabel}
          </button>
        )}
      </div>

      <p className="suggestion-offer-name">{name}</p>
      <p className="suggestion-offer-stops">{stops}</p>

      {homeScore !== undefined && (
        <div className="suggestion-offer-compare">
          <CompareBarRow label="Home" score={homeScore} />
          <CompareBarRow label="This trip" score={score} />
        </div>
      )}

      {days.length > 0 && (
        <div
          className="suggestion-offer-profile"
          role="img"
          aria-label={`Sun score by day: ${days.join(', ')}`}
        >
          {days.map((dayScore, index) => (
            <SunBar
              key={index}
              score={dayScore}
              trackHeight={22}
              radius="sm"
              className="suggestion-offer-bar"
            />
          ))}
        </div>
      )}

      <p className="suggestion-offer-stats">{stats}</p>
    </div>
  );
}
