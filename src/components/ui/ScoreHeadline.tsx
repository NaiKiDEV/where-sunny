import { scoreBand } from '../../lib/scoreColor';

export interface ScoreHeadlineProps {
  /** 0-100, shown as a whole number. */
  score: number;
  /** Band word. Defaults to scoreBand(score).word. */
  word?: string;
  /** Place or day, e.g. "Kernavė" or "Sunday 13 April". */
  name: string;
  /** Summary line, e.g. "9.4h sun · 19° · 35 km north-west". */
  sub: string;
  /** Accent line under the sub. Absent on 3 of 9 instances. */
  note?: string;
  className?: string;
}

/**
 * Big score-plus-place headline inside Hero Card (v2 design node GWUEV). The
 * numeral is plain ink, not the score-ramp colour - that ramp lives in the
 * bars elsewhere in the card, so this component never imports scoreVar().
 *
 * Numeral and word are exposed as one aria-label (as in ScoreSeal) so a
 * screen reader announces "88, Glorious" instead of two disconnected
 * fragments; the visible spans are aria-hidden to avoid double announcement.
 */
export function ScoreHeadline({ score, word, name, sub, note, className }: ScoreHeadlineProps) {
  const rounded = Math.round(score);
  const displayWord = word ?? scoreBand(score).word;
  const classes = className ? `score-headline ${className}` : 'score-headline';

  return (
    <div className={classes}>
      <div
        className="score-headline-numeral"
        role="group"
        aria-label={`${rounded}, ${displayWord}`}
      >
        <span className="score-headline-score" aria-hidden="true">
          {rounded}
        </span>
        <span className="score-headline-word" aria-hidden="true">
          {displayWord}
        </span>
      </div>
      <div className="score-headline-body">
        <h2 className="score-headline-name">{name}</h2>
        <p className="score-headline-sub">{sub}</p>
        {note != null && <p className="score-headline-note">{note}</p>}
      </div>
    </div>
  );
}
