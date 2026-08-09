import type { LucideIcon } from 'lucide-react';
import { ChevronRight, ChevronUp } from 'lucide-react';
import type { ReactNode } from 'react';

interface DetailFactRowProps {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  expanded?: boolean;
  onClick?: () => void;
  stacked?: boolean;
  className?: string;
}

export function DetailFactRow({
  icon: Icon,
  label,
  value,
  expanded,
  onClick,
  stacked,
  className,
}: DetailFactRowProps) {
  const icon = <Icon className="fact-row-icon" size={17} strokeWidth={2} aria-hidden />;

  if (stacked) {
    const classes = ['fact-row', 'is-stacked', className].filter(Boolean).join(' ');
    return (
      <div className={classes}>
        {icon}
        <div className="fact-row-body">
          <span className="fact-row-key">{label}</span>
          {value}
        </div>
      </div>
    );
  }

  const body = (
    <>
      {icon}
      <span className="fact-row-body">
        <span className="fact-row-key">{label}</span>
        <span className="fact-row-value">{value}</span>
      </span>
    </>
  );

  if (!onClick) {
    const classes = ['fact-row', className].filter(Boolean).join(' ');
    return <div className={classes}>{body}</div>;
  }

  const classes = ['fact-row', 'is-expandable', 'touch-target', className]
    .filter(Boolean)
    .join(' ');
  const Chevron = expanded ? ChevronUp : ChevronRight;

  return (
    <button type="button" className={classes} aria-expanded={expanded} onClick={onClick}>
      {body}
      <Chevron className="fact-row-chevron" size={18} strokeWidth={2} aria-hidden />
    </button>
  );
}
