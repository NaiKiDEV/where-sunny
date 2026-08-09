import { LocateFixed } from 'lucide-react';
import { IconButton } from '../ui/IconButton';

interface RecenterChipProps {
  visible: boolean;
  onRecenter: () => void;
}

/**
 * Resume-follow control. Appears only after a manual pan has dropped the camera
 * lock - the one sanctioned floating control over the In-Trip map. The design
 * (node U9959 "Recenter") draws this as a bespoke 52px circle rather than an
 * Icon Button instance, but the shape and floating-glass treatment are
 * identical, so it reuses the v2 IconButton (enlarged and recoloured for the
 * always-dark surface via intrip.css) rather than duplicating its focus/hover/
 * press handling.
 */
export function RecenterChip({ visible, onRecenter }: RecenterChipProps) {
  if (!visible) return null;
  return (
    <IconButton
      icon={LocateFixed}
      label="Recenter"
      size={22}
      onClick={onRecenter}
      className="intrip-recenter"
    />
  );
}
