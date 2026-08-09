import type { CSSProperties } from 'react';
import type { DayConsensus } from '../../core/scoring/consensus';
import { scoreVar } from '../../lib/scoreColor';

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
 *
 * Columns, not stacked rows (design node BRsy0 "Consensus Bars"): the question
 * is whether three readings land together, and three bars side by side answer
 * it at a glance where a vertical list of tracks makes it a comparison you
 * have to perform. Bar colour follows the score ramp rather than the design's
 * literal $score-4 - its sample happens to be three glorious scores, and a
 * fixed colour would say "glorious" under a set of gloomy ones.
 */
export function ConsensusBlock({ consensus, isLoading }: { consensus?: DayConsensus; isLoading: boolean }) {
  if (isLoading) {
    return <div className="consensus consensus-loading">Checking forecast models…</div>;
  }
  if (!consensus || consensus.scores.length < 2) return null;

  return (
    <div className="consensus">
      <div className="consensus-head">
        <span className="consensus-label">Model agreement</span>
        <span className={`consensus-level consensus-level-${consensus.level}`}>
          {levelLabel(consensus)}
        </span>
      </div>
      <div className="consensus-models">
        {consensus.scores.map((s) => (
          <div key={s.model} className="consensus-model">
            <span
              className="consensus-model-bar"
              style={{ background: scoreVar(s.score) } as CSSProperties}
              role="img"
              aria-label={`${s.label} scores ${s.score}`}
            />
            <span className="consensus-model-name" aria-hidden>
              {s.label} {s.score}
            </span>
          </div>
        ))}
      </div>
      <p className="consensus-hint">{LEVEL_HINT[consensus.level]}</p>
    </div>
  );
}
