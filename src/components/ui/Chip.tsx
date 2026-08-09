import type { LucideIcon } from 'lucide-react';

interface ChipProps {
  label: string;
  icon?: LucideIcon;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

export function Chip({ label, icon: Icon, selected, onClick, className }: ChipProps) {
  const classes = ['chip', 'touch-target', selected && 'is-selected', className]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" className={classes} aria-pressed={selected} onClick={onClick}>
      {Icon && <Icon className="chip-icon" size={16} strokeWidth={2.2} aria-hidden />}
      <span className="chip-label">{label}</span>
    </button>
  );
}
