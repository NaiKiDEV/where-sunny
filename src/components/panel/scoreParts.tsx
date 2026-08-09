import { Cloud, CloudRain, Droplets, Sun, Thermometer, Wind, type LucideIcon } from 'lucide-react';
import type { ScorePartId } from '../../core/scoring/explain';

export interface ScorePartMeta {
  label: string;
  Icon: LucideIcon;
  /** Class for the factor's colour bar; shared by the receipt and the explainer. */
  barClass: string;
}

/**
 * One home for each factor's label, icon, and bar colour, so the per-day score
 * receipt (ScoreBreakdown) and the "how it works" explainer never disagree on
 * what a factor is called or how it looks.
 */
export const SCORE_PART_META: Record<ScorePartId, ScorePartMeta> = {
  sun: { label: 'Sunshine', Icon: Sun, barClass: 'breakdown-bar-sun' },
  warmth: { label: 'Warmth', Icon: Thermometer, barClass: 'breakdown-bar-warmth' },
  // "Clear sky", not "Clouds" (design node cLjM5): the part scores the absence
  // of cloud, so naming it after what it rewards keeps the label and the sign
  // of its points pointing the same way.
  cloud: { label: 'Clear sky', Icon: Cloud, barClass: 'breakdown-bar-cloud' },
  rain: { label: 'Rain risk', Icon: CloudRain, barClass: 'breakdown-bar-rain' },
  // Shares the rain bar colour on purpose: chance and amount are one family,
  // and reusing it keeps the palette to the colours panel.css already defines.
  rainAmount: { label: 'Rain amount', Icon: Droplets, barClass: 'breakdown-bar-rain' },
  wind: { label: 'Wind', Icon: Wind, barClass: 'breakdown-bar-wind' },
};
