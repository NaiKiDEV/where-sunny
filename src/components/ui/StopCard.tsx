interface StopCardProps {
  name: string;
  /** ISO country code, e.g. "ES". */
  country: string;
  /** Pre-formatted summary, e.g. "13 h sun · 28° · sets 21:06". */
  meta: string;
  /** 0-100, displayed as a whole number. */
  score: number;
  onClick?: () => void;
  className?: string;
}

/**
 * One stop on a trip itinerary (v2 design node bvaAm, "Stop Card"). The 300px
 * design width is a canvas artifact - every instance overrides the root to
 * fill_container, so the card always spans whatever row it sits in.
 *
 * Renders as a real button only when `onClick` is given, so a read-only stop
 * (e.g. a completed leg) never announces itself as interactive. A clicked
 * button's default accessible name is its child text run together with no
 * punctuation ("Cádiz ES 13 h sun · 28° · sets 21:06 92") - `aria-label`
 * replaces that with one coherent phrase.
 */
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
