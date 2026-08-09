import { SunBar } from './SunBar';

interface TripCardProps {
  name: string;
  when: string;
  days: number[];
  stops: string;
  distance: string;
  active?: boolean;
  badge?: string;
  onClick?: () => void;
  className?: string;
}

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
