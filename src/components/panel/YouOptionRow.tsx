import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

interface YouOptionRowProps {
  label: ReactNode;
  detail?: ReactNode;
  active: boolean;
  onClick: () => void;
}

export function YouOptionRow({ label, detail, active, onClick }: YouOptionRowProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      className={`you-option-row touch-target${active ? ' is-active' : ''}`}
      onClick={onClick}
    >
      <span className="you-option-row-body">
        <span className="you-option-row-label">{label}</span>
        {detail && <span className="you-option-row-detail">{detail}</span>}
      </span>
      {active && <Check className="you-option-row-check" size={17} strokeWidth={2.4} aria-hidden />}
    </button>
  );
}
