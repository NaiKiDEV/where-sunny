import type { CSSProperties } from 'react';
import { scoreVar } from '../../lib/scoreColor';
import { scoreWord } from '../../lib/scoreLabel';

export interface RecentPlaceChipProps {
  label: string;
  /**
   * 0-100. Drives the dot colour through the score ramp. Omit when the place
   * has no score yet (a fresh geocode/airport match before its forecast
   * loads) - the dot does not render at all, never a placeholder or a 0.
   */
  score?: number;
  onClick?: () => void;
  className?: string;
}

/**
 * Recent-search shortcut (v2 design node qizyS). The dot is a miniature sun
 * score, not a decorative bullet, so its fill comes from scoreVar() and the
 * button's accessible name states the score - a silent dot would be the only
 * way a screen reader user could tell two recents apart in fill alone. With
 * no score, the button's accessible name falls back to the plain label - the
 * dot carried no information the label doesn't already give.
 */
export function RecentPlaceChip({ label, score, onClick, className }: RecentPlaceChipProps) {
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
    </button>
  );
}
