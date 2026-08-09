import { scoreBand } from '../../lib/scoreColor';

export interface ScoreHeadlineProps {
  score: number;
  word?: string;
  name: string;
  sub: string;
  note?: string;
  className?: string;
}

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
