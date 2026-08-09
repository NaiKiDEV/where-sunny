import { Chip } from './Chip';

export interface DatePreset<T extends string = string> {
  id: T;
  label: string;
}

interface DatePresetRowProps<T extends string> {
  presets: DatePreset<T>[];
  value: T | null;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

export function DatePresetRow<T extends string>({
  presets,
  value,
  onChange,
  ariaLabel,
  className,
}: DatePresetRowProps<T>) {
  const classes = ['date-preset-row', className].filter(Boolean).join(' ');

  return (
    <div className={classes} role="group" aria-label={ariaLabel}>
      {presets.map((preset) => (
        <Chip
          key={preset.id}
          label={preset.label}
          selected={preset.id === value}
          onClick={() => onChange(preset.id)}
        />
      ))}
    </div>
  );
}
