import { isDimScore, scoreBand } from '../../lib/scoreColor';

interface ScoreNumeralProps {
  score: number;
  word?: string;
}

export function ScoreNumeral({ score, word = scoreBand(score).word }: ScoreNumeralProps) {
  const rounded = Math.round(score);

  return (
    <div
      className={`score-numeral${isDimScore(score) ? ' is-dim' : ''}`}
      role="img"
      aria-label={`Sun score ${rounded}, ${word}`}
    >
      <span className="score-numeral-value" aria-hidden>
        {rounded}
      </span>
      <span className="score-numeral-word" aria-hidden>
        {word}
      </span>
    </div>
  );
}
