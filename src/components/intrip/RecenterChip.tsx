import { LocateFixed } from 'lucide-react';

/**
 * Resume-follow control. Appears only after a manual pan has dropped the camera
 * lock - the one sanctioned floating control over the In-Trip map.
 */
export function RecenterChip({ visible, onRecenter }: { visible: boolean; onRecenter: () => void }) {
  if (!visible) return null;
  return (
    <button type="button" className="intrip-recenter" onClick={onRecenter}>
      <LocateFixed size={16} strokeWidth={2} aria-hidden /> Recenter
    </button>
  );
}
