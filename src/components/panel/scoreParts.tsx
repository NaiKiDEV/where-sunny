import { Cloud, CloudRain, Droplets, Sun, Thermometer, Wind, type LucideIcon } from 'lucide-react';
import type { ScorePartId } from '../../core/scoring/explain';

export interface ScorePartMeta {
  label: string;
  Icon: LucideIcon;
  
  barClass: string;
}


export const SCORE_PART_META: Record<ScorePartId, ScorePartMeta> = {
  sun: { label: 'Sunshine', Icon: Sun, barClass: 'breakdown-bar-sun' },
  warmth: { label: 'Warmth', Icon: Thermometer, barClass: 'breakdown-bar-warmth' },
  
  
  
  cloud: { label: 'Clear sky', Icon: Cloud, barClass: 'breakdown-bar-cloud' },
  rain: { label: 'Rain risk', Icon: CloudRain, barClass: 'breakdown-bar-rain' },
  
  
  rainAmount: { label: 'Rain amount', Icon: Droplets, barClass: 'breakdown-bar-rain' },
  wind: { label: 'Wind', Icon: Wind, barClass: 'breakdown-bar-wind' },
};
