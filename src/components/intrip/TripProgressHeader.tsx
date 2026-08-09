import { X } from 'lucide-react';
import { ButtonGhost } from '../ui/ButtonGhost';

interface TripProgressHeaderProps {
  tripName: string;
  offRoute: boolean;
  onExit: () => void;
}

/**
 * Top overlay for the In-Trip view: which trip, an off-route flag when it
 * matters, and the way out (design node a5pjR, "Exit Trip"). Stop-by-stop
 * progress lives in the drive sheet's own Trip Progress block (see
 * InTripView) - the design keeps this bar to identity text plus one floating
 * pill, not a second progress readout.
 */
export function TripProgressHeader({ tripName, offRoute, onExit }: TripProgressHeaderProps) {
  return (
    <header className="intrip-header">
      <div className="intrip-header-text">
        <span className="intrip-trip-name">{tripName}</span>
        {offRoute && <span className="intrip-off-route">Off the planned route</span>}
      </div>
      <ButtonGhost
        icon={X}
        label="End trip view"
        size="compact"
        onClick={onExit}
        className="intrip-exit"
      />
    </header>
  );
}
