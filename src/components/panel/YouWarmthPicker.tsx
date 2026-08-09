import { ChevronLeft } from 'lucide-react';
import { ANY_COMFORT_ID, COMFORT_PRESETS } from '../../core/scoring/score';
import { toDisplayTemp } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { ScreenHeader } from '../ui/ScreenHeader';
import { YouOptionRow } from './YouOptionRow';

interface YouWarmthPickerProps {
  onBack: () => void;
}

/**
 * You's warmth pushed surface (docs/V2-MIGRATION-STATE.md §4c) - a fixed list
 * of comfort presets. Four options, so a search field would be noise rather
 * than help (unlike the passport/currency pickers, which reuse an existing
 * search affordance because their lists are long).
 */
export function YouWarmthPicker({ onBack }: YouWarmthPickerProps) {
  const comfort = useAppStore((s) => s.comfort);
  const setComfort = useAppStore((s) => s.setComfort);
  const unit = useAppStore((s) => s.unit);

  const activeId =
    COMFORT_PRESETS.find((p) => p.idealMin === comfort.idealMin && p.idealMax === comfort.idealMax)
      ?.id ?? COMFORT_PRESETS[1].id;

  return (
    <div className="you-detail">
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back to You">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <ScreenHeader title="Warmth you enjoy" className="you-detail-header-block" />
        </div>
      </header>
      <div className="you-option-list" role="radiogroup" aria-label="Warmth you enjoy">
        {COMFORT_PRESETS.map((preset) => {
          const isAny = preset.id === ANY_COMFORT_ID;
          return (
            <YouOptionRow
              key={preset.id}
              label={preset.name}
              detail={
                isAny
                  ? 'Sun only, ignore temperature'
                  : `${Math.round(toDisplayTemp(preset.idealMin, unit))}-${Math.round(toDisplayTemp(preset.idealMax, unit))}°`
              }
              active={preset.id === activeId}
              onClick={() => {
                setComfort({ idealMin: preset.idealMin, idealMax: preset.idealMax });
                onBack();
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
