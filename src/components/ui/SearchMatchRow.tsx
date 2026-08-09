import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { IconWell } from './IconWell';
import { scoreTextColor, scoreVar } from '../../lib/scoreColor';

interface SearchMatchRowProps {
  /** Glyph for the well, e.g. MapPin. */
  icon: LucideIcon;
  name: string;
  /**
   * Short identifier badge before the name, e.g. an airport's IATA code. The
   * design models only place matches, which have no such code - this slot
   * carries the airport rows the design never drew, rather than mashing the
   * code into `name` where it would compete with the place name for weight.
   */
  code?: string;
  /** Pre-formatted context line, e.g. "Klaipėda county · 305 km · 3h 20m". */
  region: string;
  /**
   * 0-100, shown in the pill as a whole number. Omit entirely when the result
   * has no score yet (a fresh geocode/airport match before its forecast
   * loads) - the pill does not render at all, never a placeholder or a 0.
   */
  score?: number;
  onClick?: () => void;
  className?: string;
}

/**
 * One search result (v2 design node LewyG, "Search Match Row") - an icon
 * well, a name/region stack, and the sun score pill. Composes IconWell (node
 * oblPe) rather than duplicating its swatch styling.
 *
 * The design hardcodes on-amber ink on the pill because its two sample scores
 * both land mid-band; scoreTextColor() replaces that with the ink for
 * whichever band the real score falls in (on-amber alone fails 4.5:1 on the
 * lowest band). fill and ink are the only inline styles here since both are
 * score-driven and can't live in the stylesheet.
 *
 * Name and region are rendered aria-hidden and replaced by one composed
 * aria-label on the root, same idiom as PlaceRow/StopCard - otherwise a
 * screen reader runs the fragments together with no punctuation.
 */
export function SearchMatchRow({ icon, name, code, region, score, onClick, className }: SearchMatchRowProps) {
  const classes = ['search-match-row', className].filter(Boolean).join(' ');
  const label = [code, name, region, score !== undefined ? `sun score ${Math.round(score)}` : null]
    .filter(Boolean)
    .join(', ');

  const content = (
    <span className="search-match-row-content" aria-hidden="true">
      {/* Muted, not the well's default accent: both design rows that use it here
          (LewyG's Match Well, Tq4ZF's Airport Well) override the glyph to $ink-2,
          because a list of twenty identical amber pins would out-shout the names
          beside them. */}
      <IconWell icon={icon} tone="muted" size={36} />
      <span className="search-match-row-body">
        <span className="search-match-row-name">
          {code && <span className="search-match-row-code">{code}</span>}
          {name}
        </span>
        <span className="search-match-row-region">{region}</span>
      </span>
      {score !== undefined && (
        <span
          className="search-match-row-score"
          style={{ background: scoreVar(score), color: scoreTextColor(score) } as CSSProperties}
        >
          <span className="search-match-row-score-value">{Math.round(score)}</span>
        </span>
      )}
    </span>
  );

  if (onClick) {
    return (
      <button type="button" className={classes} aria-label={label} onClick={onClick}>
        {content}
      </button>
    );
  }

  // Not a widget - role="group" makes the composed aria-label the announced
  // unit instead of AT arrow-browsing drilling into the (hidden) fragments.
  return (
    <div className={classes} role="group" aria-label={label}>
      {content}
    </div>
  );
}
