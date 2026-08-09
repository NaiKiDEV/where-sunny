import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

interface YouOptionRowProps {
  /** Primary line - a plain label, or a code badge composed alongside a name. */
  label: ReactNode;
  /** Secondary line under the label, e.g. a temperature range or a hint. */
  detail?: ReactNode;
  active: boolean;
  onClick: () => void;
}

/**
 * One row in a You pushed-surface picker (passport/currency/warmth) - a
 * radio option with a steady active wash and trailing check that never
 * depends on `:hover` (ANIMATION-LANGUAGE §4a, §6 bug #2). Shared rather than
 * repeated three times: the shape is identical across all three pickers, only
 * the label/detail content differs.
 *
 * `role="radio"` + `aria-checked`, not `role="option"` inside a `listbox` -
 * a listbox obliges a single-tab-stop container with roving-tabindex/arrow-key
 * navigation (DESIGN-LANGUAGE §7.1: a role is only valid if fully
 * implemented), which these plain, individually-tabbable buttons never
 * provided. `role="radiogroup"` on the container + `role="radio"` here is the
 * pattern this codebase already uses for the same "pick one from a set of
 * buttons" shape - see `widgets/Segmented`, `ui/RangeLadder`, `ui/OverlayPopover`.
 */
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
