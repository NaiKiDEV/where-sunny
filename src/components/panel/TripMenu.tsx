import { useState } from 'react';
import { ArrowDownUp, Check, Ellipsis, Share2, Trash2 } from 'lucide-react';
import { encodeTrip } from '../../core/trip/share';
import type { Trip } from '../../core/trip/trip';
import { useShareLink } from '../../hooks/useShareLink';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { useEscapeKey } from '../widgets/overlayHooks';

interface TripMenuProps {
  trip: Trip;
  canOptimize: boolean;
  onDeleted: () => void;
}

export function TripMenu({ trip, canOptimize, onDeleted }: TripMenuProps) {
  const deleteTrip = useAppStore((s) => s.deleteTrip);
  const optimizeTripOrder = useAppStore((s) => s.optimizeTripOrder);
  const { copied, share } = useShareLink();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const close = () => {
    setOpen(false);
    setConfirming(false);
  };
  useEscapeKey(open, close);

  const shareTrip = () =>
    share(
      trip.name,
      `${window.location.origin}${window.location.pathname}?trip=${encodeTrip(trip)}`,
    );

  return (
    <div className="trip-menu">
      <button
        type="button"
        className="icon-button trip-menu-trigger"
        aria-label="More trip actions"
        aria-haspopup={confirming ? 'dialog' : 'menu'}
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Ellipsis className="icon-button-glyph" size={20} strokeWidth={2} aria-hidden />
      </button>
      {open && <div className="menu-backdrop" onClick={close} />}
      {open && !confirming && (
        <div className="menu-popover" role="menu" aria-label="Trip actions">
          {trip.stops.length > 0 && (
            <button type="button" role="menuitem" className="menu-item touch-target" onClick={shareTrip}>
              <span className="menu-item-icon" aria-hidden>
                {copied ? <Check size={18} strokeWidth={2} /> : <Share2 size={18} strokeWidth={2} />}
              </span>
              <span className="menu-item-label">{copied ? 'Link copied' : 'Share trip'}</span>
            </button>
          )}
          {canOptimize && (
            <button
              type="button"
              role="menuitem"
              className="menu-item touch-target"
              onClick={() => {
                optimizeTripOrder();
                close();
              }}
            >
              <span className="menu-item-icon" aria-hidden>
                <ArrowDownUp size={18} strokeWidth={2} />
              </span>
              <span className="menu-item-label">Optimize order</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="menu-item menu-item--danger touch-target"
            onClick={() => setConfirming(true)}
          >
            <span className="menu-item-icon" aria-hidden>
              <Trash2 size={18} strokeWidth={2} />
            </span>
            <span className="menu-item-label">Delete trip</span>
          </button>
        </div>
      )}
      {open && confirming && (
        <div
          className="menu-popover trip-menu-confirm"
          role="alertdialog"
          aria-label={`Delete ${trip.name}?`}
        >
          <p className="trip-menu-question">Delete this trip?</p>
          <div className="trip-menu-choices">
            <button
              type="button"
              className="button-ghost button-ghost--compact touch-target"
              autoFocus
              onClick={() => setConfirming(false)}
            >
              <span className="button-ghost-label">Cancel</span>
            </button>
            <ButtonGhost
              label="Delete"
              size="compact"
              className="trip-action-danger"
              onClick={() => {
                deleteTrip(trip.id);
                onDeleted();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
