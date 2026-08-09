import type { CSSProperties } from 'react';
import { scoreBand, scoreTextColor, scoreVar } from '../../lib/scoreColor';

export interface ScoreSealProps {
  /** 0-100. Drives the fill, the ink and the default word. */
  score: number;
  /** Override the band word; defaults to the band's own word from scoreBand(). */
  word?: string;
  /** Edge length in px. Default 84. */
  size?: number;
  className?: string;
}

/**
 * Score-as-badge for the v2 design (node k2IF3z, "Score Seal"). The design's
 * two sample instances both land in the top band, so it hardcodes on-amber
 * ink - that breaks on the slate low band (3.13:1), so fill and ink are both
 * computed per score via scoreVar()/scoreTextColor() instead.
 *
 * Value and word are exposed as one aria-label because neither number nor
 * word means anything alone; the visible spans are aria-hidden to avoid a
 * screen reader announcing the same content twice.
 */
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
