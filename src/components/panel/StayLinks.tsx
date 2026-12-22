import { BedDouble } from 'lucide-react';
import { stayWindow } from '../../core/dates/presets';
import type { DateRange } from '../../core/dates/range';
import { buildStayLinks, type StayLink } from '../../core/lodging/stayLinks';
import { formatWeekendDate } from '../../lib/format';
import { LinkPill } from '../ui/LinkPill';
import { TopicHead } from '../ui/TopicHead';

export interface StayLinksProps {
  placeName: string;
  countryName?: string;
  range: DateRange;
  currency?: string;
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
    <section className="topic" aria-label="Where to stay">
      <TopicHead
        icon={BedDouble}
        title="Where to stay"
        meta={`${formatWeekendDate(checkIn)} - ${formatWeekendDate(checkOut)}`}
      />
      <div className="link-pills">
        {links.map((link) => (
          <LinkPill key={link.provider} href={link.url} label={link.label} />
        ))}
      </div>
    </section>
  );
}
