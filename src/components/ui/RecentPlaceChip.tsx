import type { CSSProperties } from 'react';
import { scoreVar } from '../../lib/scoreColor';
import { scoreWord } from '../../lib/scoreLabel';

export interface RecentPlaceChipProps {
  label: string;
  country?: string;
  score?: number;
  onClick?: () => void;
  className?: string;
}

export function RecentPlaceChip({ label, country, score, onClick, className }: RecentPlaceChipProps) {
  const classes = ['recent-place-chip', 'touch-target', className].filter(Boolean).join(' ');
  const ariaLabel = score !== undefined ? `${label}, sun score ${Math.round(score)}, ${scoreWord(score)}` : undefined;

  return (
    <button type="button" className={classes} onClick={onClick} aria-label={ariaLabel}>
      {score !== undefined && (
        <span
          className="recent-place-chip-dot"
          style={{ '--recent-place-chip-dot-color': scoreVar(score) } as CSSProperties}
          aria-hidden="true"
        />
      )}
      <span className="recent-place-chip-label">{label}</span>
      {country && <span className="place-row-flag">{country}</span>}
    </button>
  );
}
