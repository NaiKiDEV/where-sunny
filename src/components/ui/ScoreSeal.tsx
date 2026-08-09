import type { CSSProperties } from 'react';
import { scoreBand, scoreTextColor, scoreVar } from '../../lib/scoreColor';

export interface ScoreSealProps {
  score: number;
  word?: string;
  size?: number;
  className?: string;
}

export function ScoreSeal({ score, word, size = 84, className }: ScoreSealProps) {
  const rounded = Math.round(score);
  const displayWord = word ?? scoreBand(score).word;
  const classes = ['score-seal', className].filter(Boolean).join(' ');

  return (
    <div
      className={classes}
      style={
        {
          '--seal-size': `${size}px`,
          background: scoreVar(score),
          color: scoreTextColor(score),
        } as CSSProperties
      }
      role="img"
      aria-label={`${rounded}, ${displayWord}`}
    >
      <span className="score-seal-value" aria-hidden="true">
        {rounded}
      </span>
      <span className="score-seal-word" aria-hidden="true">
        {displayWord}
      </span>
    </div>
  );
}
