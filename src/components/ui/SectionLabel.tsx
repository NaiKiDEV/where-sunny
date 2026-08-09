import type { ReactNode } from 'react';

interface SectionLabelAction {
  
  label: string;
  onClick: () => void;
}

interface SectionLabelProps {
  
  text: string;
  
  meta?: ReactNode;
  
  action?: SectionLabelAction;
  className?: string;
}


export function SectionLabel({ text, meta, action, className }: SectionLabelProps) {
  const classes = className ? `section-label ${className}` : 'section-label';

  return (
    <div className={classes}>
      <span className="section-label-text">{text}</span>
      {meta != null ? (
        <span className="section-label-meta">{meta}</span>
      ) : (
        action && (
          <button type="button" className="section-label-action" onClick={action.onClick}>
            {action.label}
          </button>
        )
      )}
    </div>
  );
}
