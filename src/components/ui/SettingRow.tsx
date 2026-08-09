import { ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface SettingRowProps {
  /** Leading glyph, always shown. */
  icon: LucideIcon;
  /** Row title. Truncates before it pushes the trailing content off the row. */
  label: string;
  /** Right-aligned value text. Omitted on 4 of 20 instances. Ignored when `trailing` is given. */
  value?: string;
  /** Replaces the value+chevron entirely - e.g. a <Segmented> for Appearance. */
  trailing?: ReactNode;
  /**
   * When given (and `trailing` is not) the row becomes a button and shows the
   * chevron. Ignored when `trailing` is also given: a row hosting its own
   * interactive control must not itself be a nested interactive element.
   */
  onClick?: () => void;
  className?: string;
}

/**
 * One row of the "You" settings screen (v2 design node O4yOY, "Setting Row").
 * Some instances navigate to a picker (value + chevron); others swap the
 * trailing slot for an inline control such as <Segmented> (e.g. Appearance).
 * Those two shapes can never both be interactive, so the row is a <button>
 * only in the navigate case and a plain <div> whenever it hosts its own
 * control - nesting a button inside a button is invalid and breaks keyboard
 * navigation.
 */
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
