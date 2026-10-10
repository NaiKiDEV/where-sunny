export interface RangeLadderStep<T extends string = string> {
  id: T;
  label: string;
  reach: string;
}

interface RangeLadderProps<T extends string> {
  steps: RangeLadderStep<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

export function RangeLadder<T extends string>({
  steps,
  value,
  onChange,
  ariaLabel,
  className,
}: RangeLadderProps<T>) {
  const classes = ['range-ladder', className].filter(Boolean).join(' ');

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
