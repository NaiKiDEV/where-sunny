import type { CSSProperties } from 'react';
import { scoreVar } from '../../lib/scoreColor';

export interface CompareBarRowProps {
  label: string;
  score: number;
  className?: string;
}

function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, score));
}

export function CompareBarRow({ label, score, className }: CompareBarRowProps) {
  const pct = clampScore(score);
  const displayScore = Math.round(pct);
  const rowClasses = ['compare-bar-row', className].filter(Boolean).join(' ');

  return (
    <div className={rowClasses} role="img" aria-label={`${label}, ${displayScore}`}>
      <span className="compare-bar-row-label" aria-hidden="true">
        {label}
      </span>
      <span className="compare-bar-row-track" aria-hidden="true">
        <span
          className="compare-bar-row-bar"
          style={{ width: `${pct}%`, background: scoreVar(score) } as CSSProperties}
        />
      </span>
      <span className="compare-bar-row-value" aria-hidden="true">
        {displayScore}
      </span>
    </div>
  );
}
