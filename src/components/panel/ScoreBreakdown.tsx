import { explainScore, type ScorePart } from '../../core/scoring/explain';
import { comfortTemp } from '../../core/scoring/score';
import type { ScoredDay } from '../../core/types';
import {
  formatRainAmount,
  formatSunHours,
  formatTemp,
  formatTempBare,
  formatWetHours,
  formatWind,
  type TempUnit,
  type UnitSystem,
} from '../../lib/format';
import { scoreWord } from '../../lib/scoreLabel';
import { useAppStore } from '../../state/store';
import { SCORE_PART_META } from './scoreParts';

/** "6 h wet · 12 mm" - whichever of the two readings the forecast carries. */
function rainAmountDetail(day: ScoredDay, system: UnitSystem): string {
  const isDry = !day.precipHours && !day.precipSum;
  if (isDry) return 'no rain in the forecast';
  const readings = [
    day.precipHours === undefined ? '' : `${formatWetHours(day.precipHours)} wet`,
    day.precipSum === undefined ? '' : formatRainAmount(day.precipSum, system),
  ];
  return readings.filter(Boolean).join(' · ');
}

function partDetail(
  id: ScorePart['id'],
  day: ScoredDay,
  idealMin: number,
  idealMax: number,
  unit: TempUnit,
  system: UnitSystem,
): string {
  switch (id) {
    case 'sun':
      return `${formatSunHours(day.sunshineDuration)} of ${formatSunHours(day.daylightDuration)} daylight`;
    case 'warmth': {
      const felt = comfortTemp(day);
      const temp = formatTemp(felt, unit);
      const feelsNote = day.apparentTempMax === undefined ? '' : ' feels-like';
      const zone = `${formatTempBare(idealMin, unit)}–${formatTempBare(idealMax, unit)}`;
      if (felt < idealMin) return `${temp}${feelsNote} - cooler than your ${zone} zone`;
      if (felt > idealMax) return `${temp}${feelsNote} - hotter than your ${zone} zone`;
      return `${temp}${feelsNote} - in your comfort zone`;
    }
    case 'cloud':
      return `${Math.round(day.cloudCoverMean)}% cloud cover`;
    case 'rain':
      return `${Math.round(day.precipProbMax)}% chance of rain`;
    case 'rainAmount':
      return rainAmountDetail(day, system);
    case 'wind':
      return day.windMax === undefined ? '' : `${formatWind(day.windMax, system)} peak wind`;
  }
}

/**
 * The score receipt: every factor of the exact formula as points with a bar,
 * so the number is never a black box.
 *
 * Bar colour is driven by the sign of the contribution, not by which factor it
 * is (design node qgX4L: every positive part is flat $amber, a negative one
 * switches to $score-0). The per-factor palette this used to draw made five
 * different colours out of one question - "did this help or hurt?" - which the
 * reader then had to decode from the sign anyway. SCORE_PART_META.barClass
 * survives for the "how it works" explainer, where the factors ARE the
 * subject and telling them apart is the point.
 */
export function ScoreBreakdown({ day }: { day: ScoredDay }) {
  const comfort = useAppStore((s) => s.comfort);
  const unit = useAppStore((s) => s.unit);
  const system = useAppStore((s) => s.unitSystem);
  const breakdown = explainScore(day, comfort);

  return (
    <div className="breakdown">
      <div className="breakdown-rows">
        {breakdown.parts.map((part) => {
          const meta = SCORE_PART_META[part.id];
          const fill = part.maxPoints === 0 ? 0 : Math.abs(part.points / part.maxPoints);
          const isNegative = part.points < 0;
          return (
            <div key={part.id} className="breakdown-row">
              <span className="breakdown-body">
                <span className="breakdown-row-head">
                  <span className="breakdown-label">{meta.label}</span>
                  <span className={`breakdown-points${isNegative ? ' is-negative' : ''}`}>
                    {part.points > 0 ? `+${part.points}` : part.points}
                  </span>
                </span>
                <span className="breakdown-track">
                  <span
                    className={`breakdown-bar${isNegative ? ' is-negative' : ''}`}
                    style={{ width: `${Math.round(fill * 100)}%` }}
                  />
                </span>
                <span className="breakdown-detail">{partDetail(part.id, day, comfort.idealMin, comfort.idealMax, unit, system)}</span>
              </span>
            </div>
          );
        })}
      </div>
      {/* Node kQ1vb closes the body with one summary line. The capped case is
          folded into it rather than kept as the separate block it used to be:
          the design draws exactly one closing line here, and "0 out of 100"
          with no explanation is the one moment this section owes the reader a
          sentence. */}
      <p className="breakdown-total">
        {breakdown.score} out of 100 · {scoreWord(breakdown.score)}
        {breakdown.isCapped && ' · penalties bottom it out'}
      </p>
    </div>
  );
}
