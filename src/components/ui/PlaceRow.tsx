import { memo } from 'react';

interface PlaceRowProps {
  name: string;
  flag: string;
  meta: string;
  score: number;
  rank?: number;
  placeKey?: string;
  onSelect?: (placeKey: string) => void;
  onClick?: () => void;
  className?: string;
}

export const PlaceRow = memo(function PlaceRow({
  name,
  flag,
  meta,
  score,
  rank,
  placeKey,
  onSelect,
  onClick,
  className,
}: PlaceRowProps) {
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

  const handleClick = onSelect && placeKey !== undefined ? () => onSelect(placeKey) : onClick;

  if (handleClick) {
    return (
      <button type="button" className={classes} aria-label={label} onClick={handleClick}>
        {content}
      </button>
    );
  }

  return (
    <div className={classes} role="group" aria-label={label}>
      {content}
    </div>
  );
});
