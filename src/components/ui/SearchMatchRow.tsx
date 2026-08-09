import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { IconWell } from './IconWell';
import { scoreTextColor, scoreVar } from '../../lib/scoreColor';

interface SearchMatchRowProps {
  icon: LucideIcon;
  name: string;
  code?: string;
  region: string;
  score?: number;
  onClick?: () => void;
  className?: string;
}

export function SearchMatchRow({ icon, name, code, region, score, onClick, className }: SearchMatchRowProps) {
  const classes = ['search-match-row', className].filter(Boolean).join(' ');
  const label = [code, name, region, score !== undefined ? `sun score ${Math.round(score)}` : null]
    .filter(Boolean)
    .join(', ');

  const content = (
    <span className="search-match-row-content" aria-hidden="true">
      {/* Muted, not the well's default accent: both design rows that use it here
          (LewyG's Match Well, Tq4ZF's Airport Well) override the glyph to $ink-2,
          because a list of twenty identical amber pins would out-shout the names
          beside them. */}
      <IconWell icon={icon} tone="muted" size={36} />
      <span className="search-match-row-body">
        <span className="search-match-row-name">
          {code && <span className="search-match-row-code">{code}</span>}
          {name}
        </span>
        <span className="search-match-row-region">{region}</span>
      </span>
      {score !== undefined && (
        <span
          className="search-match-row-score"
          style={{ background: scoreVar(score), color: scoreTextColor(score) } as CSSProperties}
        >
          <span className="search-match-row-score-value">{Math.round(score)}</span>
        </span>
      )}
    </span>
  );

  if (onClick) {
    return (
      <button type="button" className={classes} aria-label={label} onClick={onClick}>
        {content}
      </button>
    );
  }

  return (
    <div className={classes} role="group" aria-label={label}>
      {content}
    </div>
  );
}
