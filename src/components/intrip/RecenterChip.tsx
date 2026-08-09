import { LocateFixed } from 'lucide-react';
import { IconButton } from '../ui/IconButton';

interface RecenterChipProps {
  visible: boolean;
  onRecenter: () => void;
}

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
