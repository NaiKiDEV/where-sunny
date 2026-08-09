interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

type SegmentedVariant = 'floating' | 'inset';

interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  variant?: SegmentedVariant;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'floating',
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`segmented${variant === 'inset' ? ' segmented--inset' : ''}`}
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          className={`segmented-option touch-target${option.id === value ? ' is-active' : ''}`}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
