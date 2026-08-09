import type { DayForecast, ScoredDay } from '../core/types';
import { dayLabel, formatClock, formatSunHours } from './format';

/**
 * Below this the day reads as simply dry, so naming a percentage would give a
 * non-event more words than the sunshine it sits beside.
 */
const RAIN_MENTION_PCT = 15;

/**
 * Under half an hour of sunshine is not a duration worth stating - "0.3 h of
 * sun" reads as precision the forecast does not have at that end of the scale.
 */
const MIN_STATED_SUNSHINE_S = 1800;

/**
 * The one-line reason under the score (v2 node QSDA5 "Verdict Line", B8
 * "Verdict · score, word and the one-line reason").
 *
 * The design's own sample opens with a ranking claim - "The clearest place in
 * range on Saturday" - which this deliberately does not reproduce: the detail
 * screen is handed one place and never sees the field it was ranked against,
 * and a standing it cannot check is exactly the kind of figure the project
 * refuses to invent. What is left is the two facts the design's own sentence
 * ends on, which are real: how much sun, and whether it rains.
 */
export function verdictLine(day: ScoredDay, now = new Date()): string {
  const sun =
    day.sunshineDuration >= MIN_STATED_SUNSHINE_S
      ? `${formatSunHours(day.sunshineDuration)} of sun`
      : 'Barely any sun';
  const rain =
    day.precipProbMax < RAIN_MENTION_PCT
      ? 'no rain in the window'
      : `a ${Math.round(day.precipProbMax)}% chance of rain`;

  const label = dayLabel(day.date, now);
  const when = label === 'Today' || label === 'Tomorrow' ? label.toLowerCase() : `on ${label}`;

  return `${sun} and ${rain} ${when}.`;
}

/**
 * The hero's sub-line, "Sunrise 07:24 · Sunset 21:06" (v2 node QSDA5 "Verdict
 * Sub"). Null when the forecast carried neither time - both are optional on
 * DayForecast, and a half-written line is worse than none.
 *
 * Takes a DayForecast rather than the ScoredDay beside it because sun times
 * ride on PLACE_DAILY_VARS only: the bulk grid request that ranks places
 * deliberately leaves them off (see openMeteo.ts), so the scored day a caller
 * already holds will never carry them.
 */
export function sunTimesLine(day: DayForecast): string | null {
  const rise = day.sunrise ? formatClock(day.sunrise) : '';
  const set = day.sunset ? formatClock(day.sunset) : '';
  const parts = [rise && `Sunrise ${rise}`, set && `Sunset ${set}`].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}
