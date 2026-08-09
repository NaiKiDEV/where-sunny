interface CalendarDateRowProps {
  /** Chip text: "15 Aug" for a day, "15-17 Aug" or "28 Aug - 3 Sep" for a span. */
  date: string;
  /** What the date is - a holiday's own name, or "Long weekend". */
  name: string;
  /** The qualifying line under the name ("Public holiday · falls in your dates"). */
  meta: string;
  /**
   * Warms the chip to amber. The design reserves it for dates that land inside
   * the user's own travel span, so the trip-relevant entries read first.
   */
  highlighted?: boolean;
}

/**
 * One dated entry in the place detail's Local calendar list (v2 design node
 * `qzsd2`, "Calendar Date Row"): a date chip beside a name and a qualifying
 * line. Renders a `<dt>`/`<dd>` pair rather than one element - the pairs are
 * laid out by `.cal-list`'s grid, which is what gives every chip one width and
 * every name one left edge.
 */
export function CalendarDateRow({ date, name, meta, highlighted }: CalendarDateRowProps) {
  const chipClasses = ['cal-row-chip', highlighted && 'is-highlighted'].filter(Boolean).join(' ');

  return (
    <>
      <dt className={chipClasses}>{date}</dt>
      <dd className="cal-row-body">
        <span className="cal-row-name">{name}</span>
        <span className="cal-row-meta">{meta}</span>
      </dd>
    </>
  );
}
