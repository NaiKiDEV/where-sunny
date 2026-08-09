import type { ReactNode } from 'react';

interface FullscreenViewProps {
  /** Names the surface for assistive tech - there is no visible title on every screen. */
  ariaLabel: string;
  /**
   * Keep the bottom tab dock's footprint clear. True for screens the design
   * draws with the dock still on its perch (all three search screens); false
   * for a screen that owns the whole height.
   */
  docked?: boolean;
  /** Extra class on the root, for screen-specific paint. */
  className?: string;
  children: ReactNode;
}

/**
 * A screen that takes over the app surface, rather than a card floating over it.
 *
 * The design draws its heavier surfaces this way - search (nodes tBiTU/a7xUsh/
 * w4cMq) is the first of them - and the reason is practical, not stylistic: a
 * modal capped at 70dvh gives a long results list a scroll region barely taller
 * than three rows, inside a page that cannot scroll. A full screen gives the
 * list the whole viewport.
 *
 * Deliberately *not* `aria-modal`: `docked` screens leave the tab dock visible
 * and tappable, so claiming everything behind this is inert would be a lie to a
 * screen reader. Keyboard containment is dropped for the same reason - Tab
 * should be able to reach the dock the user can see. Callers still own Escape
 * (`useEscapeKey`) and focus restoration (`useReturnFocus`).
 *
 * `role="dialog"` is likewise absent: this is a pushed view in the app's own
 * navigation, and the affordance out of it is the visible Cancel control, not a
 * dialog contract.
 */
export function FullscreenView({
  ariaLabel,
  docked = false,
  className,
  children,
}: FullscreenViewProps) {
  const classes = ['fullscreen-view', docked && 'fullscreen-view--docked', className]
    .filter(Boolean)
    .join(' ');

  return (
    <section className={classes} aria-label={ariaLabel}>
      <div className="fullscreen-view-scroll">
        {/* reveal-group staggers the blocks in as the screen lands
            (ANIMATION-LANGUAGE §3) - the container owns the entrance so no
            section has to animate itself. */}
        <div className="fullscreen-view-content reveal-group">{children}</div>
      </div>
    </section>
  );
}
