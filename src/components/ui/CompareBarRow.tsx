import type { CSSProperties } from 'react';
import { scoreVar } from '../../lib/scoreColor';

export interface CompareBarRowProps {
  /** Short row label, e.g. "Now" or "Home". */
  label: string;
  /** 0-100. Drives the bar length and its ramp colour. */
  score: number;
  className?: string;
}

/** Out-of-range scores still have to draw *something* - a full or empty bar,
 *  never a broken CSS percentage. Mirrors SunBar's clamp. */
function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, score));
}

/**
 * One row of a compare chart - a label, a score-coloured bar sized to the
 * score, and the score itself, e.g. "Now" vs "Home" in a sun comparison.
 * Several rows stack to form the chart, so each has to read on its own.
 *
 * Design node L9CAc (Compare Bar Row) has no instances in the .pen file - the
 * design never places it on a screen - but it is the app's own answer to the
 * one question the product exists to answer, so it carries the "vs staying
 * home" comparison on HomeAnchor, ConsensusBlock and SuggestionCard.
 *
 * Label, track and value are all decorative once the row has one accessible
 * name - a sighted user reads "Now ... 88" from three nodes, a screen reader
 * gets the same pairing from one - so the row is exposed as a single
 * role="img" and its children are hidden from assistive tech.
 */
export function CompareBarRow({ label, score, className }: CompareBarRowProps) {
  const pct = clampScore(score);
  // Displayed value is clamped too, so it never shows e.g. "130" over a bar
  // that visibly stops at the end of the track.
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
