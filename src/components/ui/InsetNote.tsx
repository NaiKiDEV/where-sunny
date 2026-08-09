import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface InsetNoteProps {
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
}

export function InsetNote({ icon: Icon, children, className }: InsetNoteProps) {
  const classes = className ? `inset-note ${className}` : 'inset-note';

  return (
    <div className={classes}>
      <Icon className='inset-note-icon' size={16} aria-hidden />
      <p className='inset-note-text'>{children}</p>
    </div>
  );
}
