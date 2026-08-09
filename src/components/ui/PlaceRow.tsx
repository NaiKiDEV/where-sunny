interface PlaceRowProps {
  name: string;
  flag: string;
  meta: string;
  score: number;
  rank?: number;
  onClick?: () => void;
  className?: string;
}

export function PlaceRow({ name, flag, meta, score, rank, onClick, className }: PlaceRowProps) {
  const roundedScore = Math.round(score);
  const classes = ['place-row', className].filter(Boolean).join(' ');
  const label = [
    rank !== undefined ? `Rank ${rank}` : null,
    name,
    flag,
    meta,
    `sun score ${roundedScore}`,
  ]
    .filter(Boolean)
    .join(', ');

  const content = (
    <span className="place-row-content" aria-hidden="true">
      {rank !== undefined && <span className="place-row-rank">{rank}</span>}
      <span className="place-row-body">
        <span className="place-row-title">
          <span className="place-row-name">{name}</span>
          <span className="place-row-flag">{flag}</span>
        </span>
        <span className="place-row-meta">{meta}</span>
      </span>
      <span className="place-row-score">{roundedScore}</span>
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
