import { BedDouble } from 'lucide-react';
import { stayWindow } from '../../core/dates/presets';
import type { DateRange } from '../../core/dates/range';
import { buildStayLinks, type StayLink } from '../../core/lodging/stayLinks';
import { formatWeekendDate } from '../../lib/format';

export interface StayLinksProps {
  placeName: string;
  countryName?: string;
  /** The travel span; a single-day range still books the one night (stayWindow). */
  range: DateRange;
  currency?: string; // ISO 4217
}

/**
 * "Where to sleep" deep-links (Booking.com / Airbnb / Google Hotels) with the
 * user's real travel dates pre-filled - the lodging counterpart to FlightLinks,
 * same provider-row visual language. Props-only by design: no store access, no
 * fetching. The builders throw on malformed input (boundary validation); here
 * that surfaces as silence, never a crashed panel.
 */
export function StayLinks({ placeName, countryName, range, currency }: StayLinksProps) {
  const { checkIn, checkOut } = stayWindow(range);
  let links: StayLink[];
  try {
    links = buildStayLinks(placeName, countryName, checkIn, checkOut, currency);
  } catch {
    return null;
  }

  return (
    <section className="stay-links" aria-label="Where to stay">
      <div className="stay-links-head">
        <BedDouble size={15} strokeWidth={2} aria-hidden />
        <span>
          Where to stay · {formatWeekendDate(checkIn)} - {formatWeekendDate(checkOut)}
        </span>
      </div>
      <div className="stay-provider-links">
        {links.map((link) => (
          <a
            key={link.provider}
            className="stay-link"
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {link.label} ↗
          </a>
        ))}
      </div>
    </section>
  );
}
