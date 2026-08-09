import type { LucideIcon } from 'lucide-react';
import { ButtonGhost } from './ButtonGhost';
import { ButtonPrimary } from './ButtonPrimary';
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
  actionLabel: string;
  onAction?: () => void;
  actionVariant?: 'ghost' | 'primary';
  actionIcon?: LucideIcon;
  highlighted?: boolean;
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
  actionLabel,
  onAction,
  actionVariant = 'ghost',
  actionIcon,
  highlighted = false,
  className,
}: SuggestionCardProps) {
  const classes = ['suggestion-offer-card', highlighted && 'is-highlighted', className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      <div className="suggestion-offer-kind">
        <KindIcon size={14} strokeWidth={2} aria-hidden className="suggestion-offer-kind-icon" />
        <span className="suggestion-offer-kind-label">{kindLabel}</span>
      </div>

      <p className="suggestion-offer-name">{name}</p>
      <p className="suggestion-offer-stops">{stops}</p>

      {/* The spine, restored: positioned right after identity (kind/name/
          stops) and ahead of the day-by-day detail below, same order
          HomeAnchor uses for its own identity -> verdict -> proof sequence.
          Omitted by the caller (undefined homeScore) rather than plotting a
          baseline against itself for the "staying put" offer. */}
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

      <div className="suggestion-offer-footer">
        <p className="suggestion-offer-stats">{stats}</p>
        {actionVariant === 'primary' && actionIcon ? (
          <ButtonPrimary
            icon={actionIcon}
            label={actionLabel}
            onClick={onAction}
            className="suggestion-offer-action"
          />
        ) : (
          <ButtonGhost
            label={actionLabel}
            icon={actionIcon}
            size="compact"
            onClick={onAction}
            className="suggestion-offer-action"
          />
        )}
      </div>
    </div>
  );
}
