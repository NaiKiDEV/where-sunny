import { X } from 'lucide-react';

interface TripProgressHeaderProps {
  tripName: string;
  /** 1-based position of the stop being driven toward. */
  stopNumber: number;
  stopCount: number;
  offRoute: boolean;
  onExit: () => void;
}

/** Slim top bar for the In-Trip view: which trip, which stop, and a way out. */
export function TripProgressHeader({
  tripName,
  stopNumber,
  stopCount,
  offRoute,
  onExit,
}: TripProgressHeaderProps) {
  return (
    <header className="intrip-header">
      <div className="intrip-header-text">
        <span className="intrip-trip-name">{tripName}</span>
        <span className="intrip-stop-count">
          {offRoute
            ? 'Off the planned route'
            : stopCount === 0
              ? 'No stops yet'
              : `Stop ${stopNumber} of ${stopCount}`}
        </span>
      </div>
      <button
        type="button"
        className="intrip-exit touch-target"
        onClick={onExit}
        aria-label="Leave trip view"
      >
        <X size={18} strokeWidth={2.2} aria-hidden />
      </button>
    </header>
  );
}
