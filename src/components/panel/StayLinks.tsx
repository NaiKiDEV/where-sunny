import { BedDouble } from 'lucide-react';
import { stayWindow } from '../../core/dates/presets';
import type { DateRange } from '../../core/dates/range';
import { buildStayLinks, type StayLink } from '../../core/lodging/stayLinks';
import { formatWeekendDate } from '../../lib/format';

export interface StayLinksProps {
  placeName: string;
  countryName?: string;
  range: DateRange;
  currency?: string; // ISO 4217
}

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
