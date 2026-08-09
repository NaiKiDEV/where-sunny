interface PlaceRowProps {
  name: string;
  /** ISO country code shown next to the name, e.g. "ES". */
  flag: string;
  /** Pre-formatted summary line, e.g. "13h sun · 28° · 1 940 km". */
  meta: string;
  /** 0-100, displayed as a whole number. */
  score: number;
  /** Position in the list. Omit where the list is not ranked. */
  rank?: number;
  onClick?: () => void;
  className?: string;
}

/**
 * One entry in a place list (v2 design node e6iEh, "Place Row") - rank, name +
 * country code, a meta summary line, and the sun score, over a warm wash. Used
 * 27 times across ranked and unranked lists; every instance supplies its own
 * content and none is ever disabled, so this component has no empty/loading
 * state to model.
 *
 * The visible fragments are rendered `aria-hidden` and replaced by one
 * composed `aria-label` on the root - without that, a screen reader
 * concatenates the four text nodes with no punctuation ("Cádiz ES 13h sun ·
 * 28° · 1,940 km92") and the bare trailing number never reads as a score.
 */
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

  // Not a widget - `role="group"` is what makes the composed aria-label the
  // announced unit instead of AT arrow-browsing drilling into the (hidden)
  // fragments one at a time.
  return (
    <div className={classes} role="group" aria-label={label}>
      {content}
    </div>
  );
}
