import { X } from 'lucide-react';
import { ButtonGhost } from '../ui/ButtonGhost';

interface TripProgressHeaderProps {
  tripName: string;
  offRoute: boolean;
  onExit: () => void;
}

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
