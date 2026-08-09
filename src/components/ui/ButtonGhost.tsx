import type { LucideIcon } from 'lucide-react';

interface ButtonGhostProps {
  label: string;
  /** Omitted on 1 of 7 instances - purely decorative when present. */
  icon?: LucideIcon;
  /** 'outline' is the bordered default; 'raised' is the filled control surface. */
  variant?: 'outline' | 'raised';
  /** 'compact' is the 10px/16px padding shape. */
  size?: 'default' | 'compact';
  fullWidth?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}

/**
 * Secondary-action pill (v2 design node cvHwf, "Button Ghost") - for actions
 * beside a primary CTA (Preview, Search a place, Watch). `variant` and
 * `fullWidth` are independent props even though the design only ever pairs
 * `raised` with a full-width row; callers may combine them freely.
 */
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
