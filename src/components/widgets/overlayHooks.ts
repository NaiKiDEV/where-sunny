import { useEffect, useRef, type RefObject } from 'react';

/**
 * Keyboard behaviour shared by every overlay in the app (see
 * docs/DESIGN-LANGUAGE.md §7.1). Each surface had been re-deriving these by
 * hand, which is how two popovers ended up with backdrop-only dismissal and how
 * the app shipped with no Tab containment at all.
 */

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Escape closes the surface. Popovers dismiss on a backdrop click too, but that
 * is pointer-only - a keyboard user has no way out without this.
 *
 * Nested surfaces (the currency picker inside the settings popover) must call
 * `stopPropagation()` on their own inner handler, or one Escape closes both.
 */
export function useEscapeKey(isOpen: boolean, onEscape: () => void): void {
  // Held in a ref so a fresh inline arrow from the caller does not resubscribe
  // the listener on every render.
  const handlerRef = useRef(onEscape);
  useEffect(() => {
    handlerRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handlerRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);
}

/**
 * Restores focus to whatever was focused before the surface opened - the half of
 * the §7.1 contract that still applies to a surface which deliberately does not
 * trap Tab. FullscreenView needs exactly this: it leaves the tab dock reachable,
 * so `useFocusTrap` would fight the affordance the screen shows, but dismissing
 * it must still put the caret back on the control that opened it instead of at
 * the top of the document.
 */
export function useReturnFocus(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) return;
    const restoreTo = document.activeElement as HTMLElement | null;
    return () => {
      // A trigger that unmounted with the surface is already detached; focus()
      // on it is a harmless no-op.
      restoreTo?.focus?.();
    };
  }, [isOpen]);
}

/**
 * Moves focus into the overlay on open, keeps Tab inside it while open, and
 * restores focus to whatever was focused before on close - the rest of the
 * `role="dialog"` contract in §7.1.
 *
 * Pass `initialFocusRef` when a specific control should receive focus (a search
 * input); otherwise the first focusable descendant does.
 */
export function useFocusTrap(
  isOpen: boolean,
  containerRef: RefObject<HTMLElement | null>,
  initialFocusRef?: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!isOpen) return;
    const container = containerRef.current;
    if (!container) return;

    const restoreTo = document.activeElement as HTMLElement | null;
    const initial =
      initialFocusRef?.current ?? container.querySelector<HTMLElement>(FOCUSABLE) ?? container;
    initial.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      // Re-queried per keypress: these overlays swap their contents while open
      // (the currency picker replaces its trigger with a live-filtered list).
      const items = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const isOutside = !container.contains(active);
      if (event.shiftKey && (active === first || isOutside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || isOutside)) {
        event.preventDefault();
        first.focus();
      }
    };

    // Capture phase so the trap still runs for surfaces that stop propagation.
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      // A trigger inside a menu that closed with the overlay is already
      // detached; focus() on it is a harmless no-op.
      restoreTo?.focus?.();
    };
  }, [isOpen, containerRef, initialFocusRef]);
}
