import { House } from 'lucide-react';
import type { ScoredPlace } from '../../core/types';
import { formatSunHours } from '../../lib/format';
import { scoreWord } from '../../lib/scoreLabel';
import { CompareBarRow } from '../ui/CompareBarRow';

const WORTH_THE_TRIP_DELTA = 15;
const GREAT_AT_HOME = 80;

function verdict(home: ScoredPlace, best: ScoredPlace | null): string {
  if (!best || best.place.key === home.place.key) return 'This is the sunniest spot around.';
  const delta = best.score - home.score;
  if (home.score >= GREAT_AT_HOME && delta < WORTH_THE_TRIP_DELTA) {
    return 'Gorgeous right here - no need to go anywhere.';
  }
  if (delta >= WORTH_THE_TRIP_DELTA) {
    return `${best.place.name} beats staying put by +${delta}. Worth the trip.`;
  }
  return 'Nowhere nearby is meaningfully sunnier. Enjoy it here.';
}

export function HomeAnchor({ home, best }: { home: ScoredPlace; best: ScoredPlace | null }) {
  // A genuine second point to plot - skipped when best IS home (the "sunniest
  // spot around" case), since a chart comparing a score with itself says
  // nothing the badge above hasn't already. CompareBarRow (ui/CompareBarRow.tsx)
  // was built for exactly this pairing and had no call site until now.
  const showCompare = best !== null && best.place.key !== home.place.key;

  return (
    <div className="home-anchor">
      <div className="home-anchor-row">
        <House className="home-anchor-icon" size={16} strokeWidth={2} aria-hidden />
        <div className="home-anchor-text">
          <span className="home-anchor-title">{home.place.name}</span>
          <span className="home-anchor-meta">
            {scoreWord(home.score)} · {formatSunHours(home.best.sunshineDuration)} of sun · staying put
          </span>
        </div>
        {/* Quiet on purpose (design node LCFwk, "Home Verdict"): a plain number,
            not scoreColor's fill+ink pair - this card states the score, it
            does not compete with the Hero Card for the score-coded verdict. */}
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
