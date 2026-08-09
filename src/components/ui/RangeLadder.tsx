import { useEffect, useRef } from 'react';

export interface RangeLadderStep {
  id: string;
  /** Tier name, e.g. "Day trip". */
  label: string;
  /** Pre-formatted reach, e.g. "300 km" or "190 mi" - the caller formats it. */
  reach: string;
}

interface RangeLadderProps {
  steps: RangeLadderStep[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Travel-range ladder (v2 design node OQknv, "Range Ladder") - a row of tier
 * steps that each state their own reach, replacing a bare distance select
 * with one that shows what choosing it actually means.
 *
 * Steps come from the caller rather than being hardcoded: the four
 * Nearby/Day trip/Getaway/Flight tiers live in the app's tier table, and the
 * reach string is unit-aware (km vs mi), so both stay owned by the caller and
 * this component only renders whatever list it is given.
 */
export function RangeLadder({ steps, value, onChange, ariaLabel, className }: RangeLadderProps) {
  const classes = ['range-ladder', className].filter(Boolean).join(' ');
  const selectedRef = useRef<HTMLButtonElement | null>(null);

  // The wide-viewport row can hold a step off-screen (range-ladder.css's
  // fixed-basis desktop treatment scrolls instead of squeezing) - bring the
  // active tier back into view on every selection change, however it
  // happened.
  // Optional-chained on the method itself too, not just the element: jsdom
  // (this project's test environment) has no scrollIntoView implementation
  // at all, unlike a real browser.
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
