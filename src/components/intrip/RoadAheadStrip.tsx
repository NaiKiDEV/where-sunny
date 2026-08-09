import {
  Check,
  CloudFog,
  CloudRain,
  CloudSnow,
  Snowflake,
  Sun,
  ThermometerSnowflake,
  ThermometerSun,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type { RoadFlag, RoadFlagKind } from '../../core/roadahead/roadAhead';
import type { TempTrend } from '../../core/roadahead/trend';
import { formatDistance, formatTemp } from '../../lib/format';
import { useAppStore } from '../../state/store';

interface FlagVisual {
  Icon: LucideIcon;
  label: string;
  /** True for genuine hazards, which get the danger tone (§Design: --color-danger for real warnings only). */
  hazard: boolean;
}

const FLAG_VISUALS: Record<RoadFlagKind, FlagVisual> = {
  ice: { Icon: Snowflake, label: 'Ice risk', hazard: true },
  snow: { Icon: CloudSnow, label: 'Snow', hazard: true },
  rain: { Icon: CloudRain, label: 'Rain', hazard: false },
  fog: { Icon: CloudFog, label: 'Low visibility', hazard: false },
  gusty: { Icon: Wind, label: 'Strong gusts', hazard: false },
};

interface RoadAheadStripProps {
  flags: RoadFlag[];
  /** Driving into a low sun along the heading. */
  glare: boolean;
  /** Getting colder/warmer ahead. */
  tempTrend: TempTrend | null;
  /** Look-ahead data still loading - "clear" would be a guess, not a reading. */
  pending: boolean;
}

/**
 * The road-ahead heads-up: driving conditions coming up along the heading, plus a
 * temperature trend and a sun-glare warning.
 *
 * The section is always present (design node CsRck, "Road Ahead"), including
 * when there is nothing to flag: a block that disappears on a clear road is
 * indistinguishable from one that broke, and a driver who cannot tell the
 * difference has to look longer to find out. The quiet state says which it is -
 * "checking" while the fetch is in flight, "clear" only once data has landed.
 */
export function RoadAheadStrip({ flags, glare, tempTrend, pending }: RoadAheadStripProps) {
  const system = useAppStore((s) => s.unitSystem);
  const unit = useAppStore((s) => s.unit);

  const nothingToFlag = flags.length === 0 && !glare && !tempTrend;
  const TrendIcon = tempTrend?.direction === 'cooling' ? ThermometerSnowflake : ThermometerSun;

  // No role="status" on the flags row: every chip carries a distance that
  // changes with each GPS fix, so a live region re-announced the whole strip
  // every few hundred metres of driving. It is a glanceable channel, not a
  // notification one. The section itself still carries the label, both
  // visibly (design node p504IL, "Road Label") and via aria-label.
  return (
    <section className="intrip-road-ahead" aria-label="Conditions on the road ahead">
      <p className="intrip-section-label">Road ahead</p>
      <div className="intrip-road-flags">
        {flags.map((flag) => {
          const { Icon, label, hazard } = FLAG_VISUALS[flag.kind];
          return (
            <span key={flag.kind} className={`intrip-road-flag${hazard ? ' is-hazard' : ''}`}>
              <Icon size={15} strokeWidth={2} aria-hidden />
              <span className="intrip-road-flag-label">{label}</span>
              <span className="intrip-road-flag-dist">{formatDistance(flag.distanceKm, system)} ahead</span>
            </span>
          );
        })}
        {tempTrend && (
          <span className="intrip-road-flag">
            <TrendIcon size={15} strokeWidth={2} aria-hidden />
            <span className="intrip-road-flag-label">
              {tempTrend.direction === 'cooling' ? 'Cooling to' : 'Warming to'} {formatTemp(tempTrend.toTempC, unit)}
            </span>
            <span className="intrip-road-flag-dist">{formatDistance(tempTrend.distanceKm, system)} ahead</span>
          </span>
        )}
        {glare && (
          <span className="intrip-road-flag is-sun">
            <Sun size={15} strokeWidth={2} aria-hidden />
            <span className="intrip-road-flag-label">Sun glare</span>
          </span>
        )}
        {nothingToFlag && (
          <span className="intrip-road-flag is-quiet">
            {!pending && <Check size={15} strokeWidth={2} aria-hidden />}
            <span className="intrip-road-flag-label">
              {pending ? 'Checking the road ahead…' : 'Nothing to flag'}
            </span>
          </span>
        )}
      </div>
    </section>
  );
}
