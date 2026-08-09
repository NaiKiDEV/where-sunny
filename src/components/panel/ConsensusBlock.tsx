import type { DayConsensus } from '../../core/scoring/consensus';
import { CompareBarRow } from '../ui/CompareBarRow';

const LEVEL_HINT = {
  high: 'Independent forecasts point the same way - plan on it.',
  medium: 'Forecast models differ a bit - check again closer to the day.',
  low: 'Forecasts genuinely conflict here - treat any single one with caution.',
} as const;

/**
 * "3 of 3 models agree" - `scores.length` is how many models specifically
 * voted for this date, `modelCount` is the total fetched with any data at
 * all (a model can be present overall and still miss one date - see
 * modelConsensus's docstring). Both are honest counts already on the object,
 * just recombined with the existing level wording. Exported so PlaceDetail
 * can reuse the exact same wording for the "Sea, air & sky" disclosure row's
 * collapsed preview (v2 Disclosure Preview) instead of drifting its own copy.
 */
export function levelLabel(consensus: DayConsensus): string {
  const prefix = `${consensus.scores.length} of ${consensus.modelCount} models`;
  if (consensus.level === 'high') return `${prefix} agree`;
  if (consensus.level === 'low') return `${prefix} disagree`;
  return `${prefix} - some spread`;
}

/**
 * Cross-checks the day's sun score against independent weather models
 * (ECMWF, GFS, ICON). When your local provider tells a different story,
 * this shows whether ANY forecast deserves confidence right now.
 */
export function ConsensusBlock({ consensus, isLoading }: { consensus?: DayConsensus; isLoading: boolean }) {
  if (isLoading) {
    return <div className="consensus consensus-loading">Checking forecast models…</div>;
  }
  if (!consensus || consensus.scores.length < 2) return null;

  return (
    <div className="consensus">
      <div className="consensus-head">
        <span className={`consensus-level consensus-level-${consensus.level}`}>
          {levelLabel(consensus)}
        </span>
        <span className="consensus-range">
          {consensus.min === consensus.max ? `score ${consensus.min}` : `score ${consensus.min}–${consensus.max}`}
        </span>
      </div>
      {/* One bar per model - the design's per-model comparison, not a table of
          numbers, since three close scores read faster as near-equal bars. */}
      <div className="consensus-models">
        {consensus.scores.map((s) => (
          <CompareBarRow key={s.model} label={s.label} score={s.score} />
        ))}
      </div>
      <p className="consensus-hint">{LEVEL_HINT[consensus.level]}</p>
    </div>
  );
}
