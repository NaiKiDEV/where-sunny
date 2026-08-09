import type { DayForecast } from '../types';
import type { ComfortPrefs } from './score';
import {
  clamp,
  comfortTemp,
  DEFAULT_COMFORT,
  rainAmountPenaltyFactor,
  SCORE_WEIGHTS,
  scoreDay,
  temperatureComfort,
  windPenaltyFactor,
} from './score';

const NORM = SCORE_WEIGHTS.sun + SCORE_WEIGHTS.temp;

export type ScorePartId = 'sun' | 'warmth' | 'cloud' | 'rain' | 'rainAmount' | 'wind';

export interface ScorePart {
  id: ScorePartId;
  
  points: number;
  
  maxPoints: number;
}

export interface ScoreBreakdown {
  parts: ScorePart[];
  
  score: number;
  
  raw: number;
  
  isCapped: boolean;
  sunshineRatio: number;
  comfort: number;
}


export function explainScore(day: DayForecast, prefs: ComfortPrefs = DEFAULT_COMFORT): ScoreBreakdown {
  const sunshineRatio =
    day.daylightDuration > 0 ? clamp(day.sunshineDuration / day.daylightDuration, 0, 1) : 0;
  const comfort = temperatureComfort(comfortTemp(day), prefs);

  const floats: { id: ScorePartId; value: number; max: number }[] = [
    { id: 'sun', value: ((SCORE_WEIGHTS.sun * sunshineRatio) / NORM) * 100, max: (SCORE_WEIGHTS.sun / NORM) * 100 },
    { id: 'warmth', value: ((SCORE_WEIGHTS.temp * comfort) / NORM) * 100, max: (SCORE_WEIGHTS.temp / NORM) * 100 },
    {
      id: 'cloud',
      value: -((SCORE_WEIGHTS.cloud * (day.cloudCoverMean / 100)) / NORM) * 100,
      max: -(SCORE_WEIGHTS.cloud / NORM) * 100,
    },
    {
      id: 'rain',
      value: -((SCORE_WEIGHTS.rain * (day.precipProbMax / 100)) / NORM) * 100,
      max: -(SCORE_WEIGHTS.rain / NORM) * 100,
    },
  ];

  
  
  if (day.precipSum !== undefined || day.precipHours !== undefined) {
    floats.push({
      id: 'rainAmount',
      value:
        -((SCORE_WEIGHTS.rainAmount * rainAmountPenaltyFactor(day.precipSum, day.precipHours)) /
          NORM) * 100,
      max: -(SCORE_WEIGHTS.rainAmount / NORM) * 100,
    });
  }

  
  
  if (day.windMax !== undefined) {
    floats.push({
      id: 'wind',
      value: -((SCORE_WEIGHTS.wind * windPenaltyFactor(day.windMax)) / NORM) * 100,
      max: -(SCORE_WEIGHTS.wind / NORM) * 100,
    });
  }

  const raw = floats.reduce((sum, f) => sum + f.value, 0);
  const score = scoreDay(day, prefs);
  const isCapped = raw < 0;

  const parts: ScorePart[] = floats.map((f) => ({
    id: f.id,
    
    
    points: Math.round(f.value) || 0,
    maxPoints: Math.round(f.max),
  }));

  if (!isCapped) {
    
    let diff = score - parts.reduce((sum, p) => sum + p.points, 0);
    const byRemainder = floats
      .map((f, i) => ({ i, remainder: f.value - Math.round(f.value) }))
      .sort((a, b) => (diff > 0 ? b.remainder - a.remainder : a.remainder - b.remainder));
    for (let k = 0; diff !== 0; k = (k + 1) % byRemainder.length) {
      parts[byRemainder[k].i].points += Math.sign(diff);
      diff -= Math.sign(diff);
    }
  }

  return { parts, score, raw, isCapped, sunshineRatio, comfort };
}
