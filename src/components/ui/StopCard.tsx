interface StopCardProps {
  name: string;
  country: string;
  meta: string;
  score: number;
  onClick?: () => void;
  className?: string;
}

export function StopCard({ name, country, meta, score, onClick, className }: StopCardProps) {
  const classes = ['stop-card', className].filter(Boolean).join(' ');
  const roundedScore = Math.round(score);

  const body = (
    <>
      <span className="stop-card-body">
        <span className="stop-card-name-line">
          <span className="stop-card-name">{name}</span>
          <span className="stop-card-country">{country}</span>
        </span>
        <span className="stop-card-meta">{meta}</span>
      </span>
      <span className="stop-card-score">{roundedScore}</span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-label={`${name}, ${country}, ${meta}, sun score ${roundedScore}`}
      >
        {body}
      </button>
    );
  }

  return <div className={classes}>{body}</div>;
}
