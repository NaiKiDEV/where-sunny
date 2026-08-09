import type { LucideIcon } from 'lucide-react';

interface ButtonPrimaryProps {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  fullWidth?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}

export function ButtonPrimary({
  icon: Icon,
  label,
  onClick,
  fullWidth,
  disabled,
  type = 'button',
  className,
}: ButtonPrimaryProps) {
  const classes = ['button-primary', fullWidth && 'button-primary--full', className]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} onClick={onClick} disabled={disabled}>
      <Icon size={18} strokeWidth={2} aria-hidden />
      <span>{label}</span>
    </button>
  );
}
