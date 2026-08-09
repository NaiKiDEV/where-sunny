import type { LucideIcon } from 'lucide-react';
import { ChevronRight, ChevronUp } from 'lucide-react';

interface DisclosureRowProps {
  icon: LucideIcon;
  label: string;
  preview?: string;
  expanded?: boolean;
  onClick?: () => void;
  iconTone?: 'default' | 'accent';
  className?: string;
}

export function DisclosureRow({
  icon: Icon,
  label,
  preview,
  expanded,
  onClick,
  iconTone = 'default',
  className,
}: DisclosureRowProps) {
  const classes = ['disclosure-row', 'touch-target', className].filter(Boolean).join(' ');
  const iconClasses =
    iconTone === 'accent' ? 'disclosure-row-icon is-accent' : 'disclosure-row-icon';
  const Chevron = expanded ? ChevronUp : ChevronRight;

  return (
    <button type="button" className={classes} aria-expanded={expanded} onClick={onClick}>
      <Icon className={iconClasses} size={19} strokeWidth={2} aria-hidden />
      <span className="disclosure-row-body">
        <span className="disclosure-row-label">{label}</span>
        {preview && <span className="disclosure-row-preview">{preview}</span>}
      </span>
      <Chevron className="disclosure-row-chevron" size={18} strokeWidth={2} aria-hidden />
    </button>
  );
}
