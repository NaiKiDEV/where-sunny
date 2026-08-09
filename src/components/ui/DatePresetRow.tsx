import { Chip } from './Chip';

export interface DatePreset<T extends string = string> {
  id: T;
  label: string;
}

interface DatePresetRowProps<T extends string> {
  presets: DatePreset<T>[];
  /** id of the selected preset, or null when a custom range is active. */
  value: T | null;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Date preset row (v2 design node hFaqQ) - a scrollable list of independent
 * toggle chips, not `Segmented`'s shared sliding track. Wired into
 * `TopControls.tsx`'s `DateRangeControl` as the control for the app's four
 * rolling windows (today/tomorrow/weekend/7 days), the one real call site -
 * generic over the id union so that site keeps `WindowId` end to end instead
 * of widening every id to `string`.
 *
 * `role="group"` + `aria-pressed` per chip is the other sanctioned pattern for
 * a single-choice filter row (DESIGN-LANGUAGE §7.1, alongside `Segmented`'s
 * `radiogroup`/`radio`/`aria-checked`): each chip is an independently
 * focusable `<button>` (`Chip`'s own semantics, see Chip.tsx), matching
 * `Segmented`'s own keyboard behaviour exactly - Tab between options,
 * Enter/Space to activate. Neither implements roving-tabindex arrow
 * navigation; this project's `radiogroup` usage doesn't either, so this is
 * parity, not a downgrade.
 */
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
