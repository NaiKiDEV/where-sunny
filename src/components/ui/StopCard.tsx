import type { CSSProperties } from 'react';
import { isDimScore, scoreVar } from '../../lib/scoreColor';

interface StopCardProps {
  number?: number;
  name: string;
  country: string;
  meta: string;
  score: number | null;
  onClick?: () => void;
  className?: string;
}

export function StopCard({ number, name, country, meta, score, onClick, className }: StopCardProps) {
  const roundedScore = score === null ? null : Math.round(score);
  const isDim = roundedScore === null || isDimScore(roundedScore);
  const classes = ['stop-card', isDim && 'is-dim', className].filter(Boolean).join(' ');
  const tone = {
    '--row-tone': roundedScore === null ? 'var(--color-line-strong)' : scoreVar(roundedScore),
  } as CSSProperties;
  const scoreText = roundedScore === null ? 'no forecast yet' : `sun score ${roundedScore}`;

  const body = (
    <>
      {number !== undefined && <span className="stop-card-number">{number}</span>}
      <span className="stop-card-body">
        <span className="stop-card-name-line">
          <span className="stop-card-name">{name}</span>
          <span className="stop-card-country">{country}</span>
        </span>
        <span className="stop-card-meta">{meta}</span>
      </span>
      <span className="stop-card-score">{roundedScore ?? '-'}</span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        style={tone}
        onClick={onClick}
        aria-label={`${number === undefined ? '' : `Stop ${number}, `}${name}, ${country}, ${meta}, ${scoreText}`}
      >
        {body}
      </button>
    );
  }

  return <div className={classes} style={tone}>{body}</div>;
}
