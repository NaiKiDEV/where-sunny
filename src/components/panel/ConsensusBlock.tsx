import type { CSSProperties } from 'react';
import type { DayConsensus } from '../../core/scoring/consensus';
import { scoreVar } from '../../lib/scoreColor';

const LEVEL_HINT = {
  high: 'Independent forecasts point the same way - plan on it.',
  medium: 'Forecast models differ a bit - check again closer to the day.',
  low: 'Forecasts genuinely conflict here - treat any single one with caution.',
} as const;

export function levelLabel(consensus: DayConsensus): string {
  const prefix = `${consensus.scores.length} of ${consensus.modelCount} models`;
  if (consensus.level === 'high') return `${prefix} agree`;
  if (consensus.level === 'low') return `${prefix} disagree`;
  return `${prefix} - some spread`;
}

export function ConsensusBlock({ consensus, isLoading }: { consensus?: DayConsensus; isLoading: boolean }) {
  if (isLoading) {
    return <div className="consensus consensus-loading">Checking forecast models...</div>;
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
