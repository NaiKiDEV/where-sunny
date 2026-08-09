import type { ScorePartId } from './explain';
import { SCORE_WEIGHTS } from './score';


export const SCORE_NORM = SCORE_WEIGHTS.sun + SCORE_WEIGHTS.temp;

export interface ScoreModelRevision {
  version: number;
  
  date: string;
  
  summary: string;
}


export const SCORE_MODEL_REVISIONS: ScoreModelRevision[] = [
  {
    version: 1,
    date: '2026-07-13',
    summary:
      'Sunshine and feels-like warmth lift the score; cloud cover, chance of rain, and strong wind pull it down.',
  },
  {
    version: 2,
    date: '2026-08-01',
    summary:
      'Adds rain amount, so a high chance of drizzle no longer scores like a high chance of a downpour. A day with no rain in the forecast is unaffected.',
  },
];


export const CURRENT_SCORE_MODEL = SCORE_MODEL_REVISIONS[SCORE_MODEL_REVISIONS.length - 1];

export const SCORE_MODEL_VERSION = CURRENT_SCORE_MODEL.version;

export type FactorDirection = 'boost' | 'penalty';

export interface ScoreFactor {
  id: ScorePartId;
  direction: FactorDirection;
  
  influence: number;
  
  blurb: string;
}


function influenceOf(weight: number): number {
  return Math.round((weight / SCORE_NORM) * 100);
}


const FACTOR_COPY: Record<ScorePartId, { direction: FactorDirection; weight: number; blurb: string }> = {
  sun: {
    direction: 'boost',
    weight: SCORE_WEIGHTS.sun,
    blurb:
      'Hours of real sunshine measured against the daylight the day actually offers, so a short winter day and a long summer one are judged fairly.',
  },
  warmth: {
    direction: 'boost',
    weight: SCORE_WEIGHTS.temp,
    blurb:
      'How close the feels-like high sits to your comfortable-temperature band. You choose the band in Settings.',
  },
  rain: {
    direction: 'penalty',
    weight: SCORE_WEIGHTS.rain,
    blurb: "The day's highest chance of rain - the single biggest thing that can sink a score.",
  },
  rainAmount: {
    direction: 'penalty',
    weight: SCORE_WEIGHTS.rainAmount,
    blurb:
      'How wet the day actually gets - hours of rain and millimetres, whichever reads worse. A passing shower barely counts against it; a soaking all-day one clearly does.',
  },
  wind: {
    direction: 'penalty',
    weight: SCORE_WEIGHTS.wind,
    blurb: 'Whether the day stays calm or turns blustery. Only a genuinely stiff wind costs much.',
  },
  cloud: {
    direction: 'penalty',
    weight: SCORE_WEIGHTS.cloud,
    blurb: 'Average cloud cover across the day - a gentle nudge on top of the sunshine reading.',
  },
};


export const SCORE_FACTORS: ScoreFactor[] = (Object.keys(FACTOR_COPY) as ScorePartId[])
  .map((id) => ({
    id,
    direction: FACTOR_COPY[id].direction,
    influence: influenceOf(FACTOR_COPY[id].weight),
    blurb: FACTOR_COPY[id].blurb,
  }))
  .sort((a, b) => b.influence - a.influence);
