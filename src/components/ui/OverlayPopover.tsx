import { useId } from 'react';
import { Navigation, type LucideIcon } from 'lucide-react';
import { Segmented } from '../widgets/Segmented';

// Generic over the id type - default is `string` so existing bare usages
// (tests, ad-hoc callers) keep working, but the real call site
// (WeatherLayerControl) instantiates with its own OverlayMode/OverlayStyle
// unions and gets typed onChange/onStyleChange with no cast, the same way
// widgets/Segmented.tsx is generic over its option ids.
export interface OverlayOption<T extends string = string> {
  id: T;
  label: string;
  hint: string;
  icon: LucideIcon;
}

export interface SegmentedOption<T extends string = string> {
  id: T;
  label: string;
}

export interface OverlayPopoverProps<T extends string = string, S extends string = string> {
  options: OverlayOption<T>[];
  value: T;
  onChange: (id: T) => void;
  /** STYLE row. Omit the whole row when not provided. */
  styleOptions?: SegmentedOption<S>[];
  styleValue?: S;
  onStyleChange?: (id: S) => void;
  /** Wind toggle row. Omit the whole row when onWindChange is not provided. */
  windLabel?: string;
  windHint?: string;
  windOn?: boolean;
  onWindChange?: (on: boolean) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Weather overlay popover (v2 design node eH4J8) - overlay mode list, optional
 * wash-style segmented control, optional wind-arrows switch.
 *
 * Call site: WeatherLayerControl, which owns the `overlay` / `overlayStyle` /
 * `windArrows` state this API mirrors.
 */
export function OverlayPopover<T extends string = string, S extends string = string>({
  options,
  value,
  onChange,
  styleOptions,
  styleValue,
  onStyleChange,
  windLabel = 'Rain movement',
  windHint = 'Wind steering direction',
  windOn = false,
  onWindChange,
  ariaLabel,
  className,
}: OverlayPopoverProps<T, S>) {
  const windLabelId = useId();
  const rootClasses = ['overlay-popover', className].filter(Boolean).join(' ');

  return (
    <div className={rootClasses}>
      <p className="overlay-popover-title">Weather overlay</p>
      <div className="overlay-popover-list" role="radiogroup" aria-label={ariaLabel}>
        {options.map((option) => {
          const Icon = option.icon;
          const isSelected = option.id === value;
          const itemClasses = ['overlay-popover-item', 'touch-target', isSelected && 'is-selected']
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={itemClasses}
              onClick={() => onChange(option.id)}
            >
              <Icon className="overlay-popover-item-icon" size={18} strokeWidth={2} aria-hidden />
              <span className="overlay-popover-item-text">
                <span className="overlay-popover-item-label">{option.label}</span>
                <span className="overlay-popover-item-hint">{option.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      {styleOptions && styleValue !== undefined && onStyleChange && (
        <>
          <div className="overlay-popover-divider" aria-hidden="true" />
          <p className="overlay-popover-title">Style</p>
          <Segmented
            options={styleOptions}
            value={styleValue}
            onChange={onStyleChange}
            ariaLabel="Overlay style"
            variant="inset"
          />
        </>
      )}

      {onWindChange && (
        <>
          <div className="overlay-popover-divider" aria-hidden="true" />
          <div className="overlay-popover-wind touch-target">
            <Navigation className="overlay-popover-item-icon" size={18} strokeWidth={2} aria-hidden />
            <span className="overlay-popover-item-text" id={windLabelId}>
              <span className="overlay-popover-item-label">{windLabel}</span>
              <span className="overlay-popover-item-hint">{windHint}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={windOn}
              aria-labelledby={windLabelId}
              className={`overlay-popover-switch${windOn ? ' is-on' : ''}`}
              onClick={() => onWindChange(!windOn)}
            >
              <span className="overlay-popover-switch-knob" aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
