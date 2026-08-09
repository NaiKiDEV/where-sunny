import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, Star } from 'lucide-react';
import type { ScoredDay } from '../../core/types';
import { scoreBand } from '../../lib/scoreColor';
import { IconButton } from '../ui/IconButton';

/**
 * Height of the pinned bar, in px. Duplicated as `--detail-bar-height` in
 * detail-hero.css because the observer below needs it as a number: the swap
 * boundary is the bar's own bottom edge, and rootMargin takes no CSS
 * variables.
 */
const DETAIL_BAR_HEIGHT = 56;

export interface DetailHeroProps {
  /** Place name, e.g. "Cádiz". */
  name: string;
  /** ISO country code shown beside the name, e.g. "ES". Omitted when unknown. */
  countryCode?: string;
  /** Distance, drive time, best day, elevation and terrain (B8's always-visible set). */
  meta: string;
  /** The selected day - drives the numeral, the band word and the compact sub-line. */
  day: ScoredDay;
  /** The one-line reason (see lib/verdict.ts). */
  verdict: string;
  /** "Sunrise 07:24 · Sunset 21:06", or null when the forecast carried neither. */
  sunTimes: string | null;
  /** Dated summary under the compact name, e.g. "Sat, 9 Aug · glorious". */
  compactSub: string;
  onBack: () => void;
  /** Watch/share are hidden for home, which can be neither watched nor shared. */
  showActions: boolean;
  isWatched: boolean;
  onToggleWatch: () => void;
  /** The share control, passed in so this component owns no share logic. */
  share: ReactNode;
}

/**
 * The place detail's header, both of its states (v2 nodes QSDA5 "Detail Hero"
 * and zzgRa "Compact Header").
 *
 * The design draws them as two screens: a full hero at rest, and a compact bar
 * once the page has scrolled. They are one sticky bar here whose *contents*
 * swap, rather than two elements that appear and disappear - a bar of fixed
 * height never shifts the content beneath it at the swap threshold, and the
 * back control is the same button in both states rather than two that happen
 * to look alike. The bar's own surface and rule do not change across the swap
 * either (see detail-hero.css) - only what sits in it does.
 *
 * Watch and share are the design's own casualty of the swap: node zzgRa draws
 * only back, name, sub and score, so those two controls belong to the resting
 * state alone. Scrolling back up is what returns them.
 */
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
    // jsdom ships no IntersectionObserver, and the resting state is the honest
    // fallback anywhere else it is missing: the hero simply never collapses.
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
