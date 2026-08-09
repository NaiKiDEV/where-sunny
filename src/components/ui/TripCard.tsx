import { SunBar } from './SunBar';

interface TripCardProps {
  name: string;
  /** e.g. "9-14 Aug · 5 stops". */
  when: string;
  /** One score per day, in order. Length drives the bar count. */
  days: number[];
  /** e.g. "Cádiz · Tarifa · Ronda · Nerja · Málaga". */
  stops: string;
  /** e.g. "1 940 km · 21 h drive". */
  distance: string;
  /** Renders the amber pill and the raised card surface. */
  active?: boolean;
  /** Pill text. Defaults to "Active". */
  badge?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * A saved trip, as a card (v2 design node cIzYO, "Trip Card").
 *
 * The design draws six Sun Bar slots and switches off the ones an instance does
 * not need - slot six is disabled on every instance. That is a canvas standing
 * in for a variable list, so this maps `days` instead of reproducing six slots.
 *
 * Renders as a real button only when `onClick` is given, and replaces the
 * default run-together accessible name with one coherent phrase.
 */
export function TripCard({
  name,
  when,
  days,
  stops,
  distance,
  active,
  badge = 'Active',
  onClick,
  className,
}: TripCardProps) {
  const classes = ['trip-card', active ? 'is-active' : null, className].filter(Boolean).join(' ');

  const body = (
    <>
      <span className="trip-card-top">
        <span className="trip-card-text">
          <span className="trip-card-name">{name}</span>
          <span className="trip-card-when">{when}</span>
        </span>
        {active && <span className="trip-card-badge">{badge}</span>}
      </span>
      {days.length > 0 && (
        <span className="trip-card-profile">
          {days.map((score, index) => (
            <SunBar
              // Days are a positional series with no identity of their own, so
              // the index is the honest key here.
              key={index}
              score={score}
              trackHeight={26}
              radius="sm"
              className="trip-card-bar"
            />
          ))}
        </span>
      )}
      <span className="trip-card-stops">{stops}</span>
      <span className="trip-card-distance">{distance}</span>
    </>
  );

  const label = `${name}, ${when}, ${stops}, ${distance}${active ? `, ${badge}` : ''}`;

  if (onClick) {
    return (
      <button type="button" className={classes} onClick={onClick} aria-label={label}>
        {body}
      </button>
    );
  }

  return <div className={classes}>{body}</div>;
}
