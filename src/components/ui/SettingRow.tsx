import { ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface SettingRowProps {
  icon: LucideIcon;
  label: string;
  value?: string;
  trailing?: ReactNode;
  onClick?: () => void;
  className?: string;
}

export function SettingRow({ icon: Icon, label, value, trailing, onClick, className }: SettingRowProps) {
  const isButton = Boolean(onClick) && !trailing;
  const classes = ['setting-row', className].filter(Boolean).join(' ');

  const trailingContent = trailing ?? (
    <>
      {value && <span className="setting-row-value">{value}</span>}
      {isButton && <ChevronRight className="setting-row-chevron" size={17} aria-hidden />}
    </>
  );

  const children = (
    <>
      <Icon className="setting-row-icon" size={18} aria-hidden />
      <span className="setting-row-label">{label}</span>
      <span className="setting-row-trailing">{trailingContent}</span>
    </>
  );

  if (isButton) {
    return (
      <button type="button" className={classes} onClick={onClick}>
        {children}
      </button>
    );
  }

  return <div className={classes}>{children}</div>;
}
