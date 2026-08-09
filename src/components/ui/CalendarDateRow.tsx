interface CalendarDateRowProps {
  date: string;
  name: string;
  meta: string;
  highlighted?: boolean;
}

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
