import { House } from 'lucide-react';
import type { ScoredPlace } from '../../core/types';
import { formatSunHours } from '../../lib/format';
import { scoreWord } from '../../lib/scoreLabel';
import { CompareBarRow } from '../ui/CompareBarRow';

const WORTH_THE_TRIP_DELTA = 15;
const GREAT_AT_HOME = 80;

function verdict(home: ScoredPlace, best: ScoredPlace | null): string {
  if (!best || best.place.key === home.place.key) return 'The sunniest place in range.';
  const delta = best.score - home.score;
  if (home.score >= GREAT_AT_HOME && delta < WORTH_THE_TRIP_DELTA) {
    return 'Already great here.';
  }
  if (delta >= WORTH_THE_TRIP_DELTA) {
    return `${best.place.name} scores ${delta} higher.`;
  }
  return 'Nowhere in range is much sunnier.';
}

export function HomeAnchor({ home, best }: { home: ScoredPlace; best: ScoredPlace | null }) {
  const showCompare = best !== null && best.place.key !== home.place.key;

  return (
    <div className="home-anchor">
      <div className="home-anchor-row">
        <House className="home-anchor-icon" size={16} strokeWidth={2} aria-hidden />
        <div className="home-anchor-text">
          <span className="home-anchor-title">{home.place.name}</span>
          <span className="home-anchor-meta">
            {scoreWord(home.score)} · {formatSunHours(home.best.sunshineDuration)} sun
          </span>
        </div>
        <span className="home-anchor-score">{home.score}</span>
      </div>
      <p className="home-anchor-verdict">{verdict(home, best)}</p>
      {showCompare && (
        <div className="home-anchor-compare">
          <CompareBarRow label="Home" score={home.score} />
          <CompareBarRow label={best.place.name} score={best.score} />
        </div>
      )}
    </div>
  );
}
