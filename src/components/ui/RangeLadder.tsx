import { useEffect, useRef } from 'react';

export interface RangeLadderStep {
  id: string;
  label: string;
  reach: string;
}

interface RangeLadderProps {
  steps: RangeLadderStep[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

export function RangeLadder({ steps, value, onChange, ariaLabel, className }: RangeLadderProps) {
  const classes = ['range-ladder', className].filter(Boolean).join(' ');
  const selectedRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [value]);

  return (
    <div role="radiogroup" aria-label={ariaLabel} className={classes}>
      {steps.map((step) => {
        const isSelected = step.id === value;
        return (
          <button
            key={step.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            ref={isSelected ? selectedRef : undefined}
            className={`range-ladder-step touch-target${isSelected ? ' is-selected' : ''}`}
            onClick={() => onChange(step.id)}
          >
            <span className="range-ladder-step-label">{step.label}</span>
            <span className="range-ladder-step-reach">{step.reach}</span>
          </button>
        );
      })}
    </div>
  );
}
