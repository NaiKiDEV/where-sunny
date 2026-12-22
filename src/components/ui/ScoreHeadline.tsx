import { ScoreNumeral } from './ScoreNumeral';

export interface ScoreHeadlineProps {
  score: number;
  word?: string;
  name: string;
  sub: string;
  note?: string;
  className?: string;
}

export function ScoreHeadline({ score, word, name, sub, note, className }: ScoreHeadlineProps) {
  const classes = className ? `score-headline ${className}` : 'score-headline';

  return (
    <div className={classes}>
      <ScoreNumeral score={score} word={word} />
      <div className="score-headline-body">
        <h2 className="score-headline-name">{name}</h2>
        <p className="score-headline-sub">{sub}</p>
        {note != null && <p className="score-headline-note">{note}</p>}
      </div>
    </div>
  );
}
