import type { LucideIcon } from 'lucide-react';

interface ButtonGhostProps {
  label: string;
  icon?: LucideIcon;
  variant?: 'outline' | 'raised';
  size?: 'default' | 'compact';
  fullWidth?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}

export function ButtonGhost({
  label,
  icon: Icon,
  variant = 'outline',
  size = 'default',
  fullWidth = false,
  onClick,
  disabled = false,
  type = 'button',
  className,
}: ButtonGhostProps) {
  const classes = [
    'button-ghost',
    'touch-target',
    variant === 'raised' && 'button-ghost--raised',
    size === 'compact' && 'button-ghost--compact',
    fullWidth && 'button-ghost--full',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} onClick={onClick} disabled={disabled}>
      {Icon && <Icon className="button-ghost-icon" size={18} strokeWidth={2} aria-hidden />}
      <span className="button-ghost-label">{label}</span>
    </button>
  );
}
