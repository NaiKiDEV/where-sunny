import { TIER_ORDER, TRAVEL_TIERS } from '../../core/candidates/tiers';
import type { TierId } from '../../core/types';
import { formatDistance, type UnitSystem } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { RangeLadder, type RangeLadderStep } from '../ui/RangeLadder';
import { DateRangeControl } from './DateRangeControl';

function tierSteps(system: UnitSystem): RangeLadderStep<TierId>[] {
  return TIER_ORDER.map((id) => ({
    id,
    label: TRAVEL_TIERS[id].label,
    reach: formatDistance(TRAVEL_TIERS[id].radiusKm, system),
  }));
}

export function FilterControls({
  variant = 'floating',
  exactDates,
}: {
  variant?: 'floating' | 'inset';
  exactDates?: boolean;
}) {
  const tier = useAppStore((s) => s.tier);
  const setTier = useAppStore((s) => s.setTier);
  const system = useAppStore((s) => s.unitSystem);

  return (
    <>
      <DateRangeControl variant={variant} exactDates={exactDates} />
      <RangeLadder
        steps={tierSteps(system)}
        value={tier}
        onChange={setTier}
        ariaLabel="How far"
      />
    </>
  );
}
