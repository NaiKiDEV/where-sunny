import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, Star } from 'lucide-react';
import type { ScoredDay } from '../../core/types';
import { scoreBand } from '../../lib/scoreColor';
import { IconButton } from '../ui/IconButton';


const DETAIL_BAR_HEIGHT = 56;

export interface DetailHeroProps {
  
  name: string;
  
  countryCode?: string;
  
  meta: string;
  
  day: ScoredDay;
  
  verdict: string;
  
  sunTimes: string | null;
  
  compactSub: string;
  onBack: () => void;
  
  showActions: boolean;
  isWatched: boolean;
  onToggleWatch: () => void;
  
  share: ReactNode;
}


export function DetailHero({
  name,
  countryCode,
  meta,
  day,
  verdict,
  sunTimes,
  compactSub,
  onBack,
  showActions,
  isWatched,
  onToggleWatch,
  share,
}: DetailHeroProps) {
  const [isCompact, setIsCompact] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const rounded = Math.round(day.score);
  const word = scoreBand(day.score).word;

  useEffect(() => {
    const node = sentinelRef.current;
    
    
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsCompact(!entry.isIntersecting),
      { rootMargin: `-${DETAIL_BAR_HEIGHT}px 0px 0px 0px` },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {/* No state modifier class: the bar is flat surface with a hairline in
          both states, so `isCompact` changes only what is inside it. */}
      <header className="detail-bar">
        <button type="button" className="detail-bar-back" onClick={onBack} aria-label="Back">
          <ChevronLeft size={21} strokeWidth={2} aria-hidden />
        </button>

        {isCompact ? (
          <>
            <div className="detail-bar-title">
              <span className="detail-bar-name">{name}</span>
              <span className="detail-bar-sub">{compactSub}</span>
            </div>
            <span
              className="detail-bar-score"
              role="img"
              aria-label={`Sun score ${rounded}, ${word}`}
            >
              {rounded}
            </span>
          </>
        ) : (
          <div className="detail-bar-actions">
            {showActions && (
              <>
                <IconButton
                  icon={Star}
                  label={isWatched ? 'Stop watching this place' : 'Watch this place'}
                  onClick={onToggleWatch}
                  className={isWatched ? 'is-watched' : undefined}
                  size={20}
                />
                {share}
              </>
            )}
          </div>
        )}
      </header>

      <div className="detail-hero">
        {/* The swap marker, at the TOP of the hero rather than its foot: the
            bar should go compact as soon as the hero starts moving under it,
            not once the whole hero has passed. Watching the foot meant ~250px
            of scrolling in a half-swapped state, with the bar's gradient no
            longer lining up with the hero's. It is absolutely positioned and a
            few px tall so it costs no layout and its threshold does not depend
            on the hero's exact resting offset - see detail-hero.css. */}
        <div ref={sentinelRef} className="detail-hero-sentinel" aria-hidden />

        <div className="detail-hero-title">
          <h2 className="detail-hero-name">
            {name}
            {countryCode && <span className="detail-hero-country">{countryCode}</span>}
          </h2>
          <p className="detail-hero-meta">{meta}</p>
        </div>

        <div className="detail-hero-verdict">
          <div className="detail-hero-score" role="img" aria-label={`Sun score ${rounded}, ${word}`}>
            <span className="detail-hero-numeral" aria-hidden>
              {rounded}
            </span>
            <span className="detail-hero-word" aria-hidden>
              {word}
            </span>
          </div>
          <div className="detail-hero-text">
            <p className="detail-hero-line">{verdict}</p>
            {sunTimes && <p className="detail-hero-sun">{sunTimes}</p>}
          </div>
        </div>
      </div>
    </>
  );
}
