import { useEffect, useRef, useState } from 'react';
import { Share2, Trash2 } from 'lucide-react';
import { encodeTrip } from '../../core/trip/share';
import type { Trip } from '../../core/trip/trip';
import { useShareLink } from '../../hooks/useShareLink';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';

export function ShareTripButton({ trip }: { trip: Trip }) {
  const { copied, share } = useShareLink();
  const shareTrip = () =>
    share(
      trip.name,
      `${window.location.origin}${window.location.pathname}?trip=${encodeTrip(trip)}`,
    );
  return (
    <ButtonGhost icon={Share2} label={copied ? 'Link copied' : 'Share'} onClick={shareTrip} />
  );
}

export function DeleteTripButton({ trip, onDeleted }: { trip: Trip; onDeleted: () => void }) {
  const deleteTrip = useAppStore((s) => s.deleteTrip);
  const [confirming, setConfirming] = useState(false);
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  if (!confirming) {
    return (
      <ButtonGhost
        icon={Trash2}
        label="Delete trip"
        className="trip-action-danger"
        onClick={() => setConfirming(true)}
      />
    );
  }

  return (
    <span className="trip-confirm" role="group" aria-label={`Delete ${trip.name}`}>
      <span className="trip-confirm-text">Delete trip?</span>
      <button
        ref={cancelRef}
        type="button"
        className="button-ghost touch-target"
        onClick={() => setConfirming(false)}
      >
        <span className="button-ghost-label">Cancel</span>
      </button>
      <ButtonGhost
        icon={Trash2}
        label="Delete"
        className="trip-action-danger"
        onClick={() => {
          deleteTrip(trip.id);
          onDeleted();
        }}
      />
    </span>
  );
}
