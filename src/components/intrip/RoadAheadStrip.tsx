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
  
  glare: boolean;
  
  tempTrend: TempTrend | null;
  
  pending: boolean;
}


export function RoadAheadStrip({ flags, glare, tempTrend, pending }: RoadAheadStripProps) {
  const system = useAppStore((s) => s.unitSystem);
  const unit = useAppStore((s) => s.unit);

  const nothingToFlag = flags.length === 0 && !glare && !tempTrend;
  const TrendIcon = tempTrend?.direction === 'cooling' ? ThermometerSnowflake : ThermometerSun;

  
  
  
  
  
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
